import asyncio
import base64
import logging
from typing import Any

import httpx

from app.config import get_settings
from app.providers.base import PollResult, ProviderError, Submission, VideoRequest
from app.storage import Storage

logger = logging.getLogger(__name__)
TRANSIENT_STATUS_CODES = frozenset({408, 429, 500, 502, 503, 504})


def _app_base_path(model_id: str) -> str:
    parts = [segment for segment in model_id.strip("/").split("/") if segment]
    if len(parts) < 2:
        raise ProviderError("provider_unavailable")
    return f"{parts[0]}/{parts[1]}"


def _encode_external_id(model_id: str, request_id: str) -> str:
    clean_model = model_id.strip("/")
    clean_req = request_id.strip()
    if not clean_model or not clean_req or "::" in clean_model:
        raise ProviderError("provider_unavailable")
    return f"{clean_model}::{clean_req}"


def _decode_external_id(external_id: str, fallback_model: str) -> tuple[str, str]:
    if "::" in external_id:
        model_id, request_id = external_id.split("::", 1)
        if model_id and request_id:
            return model_id, request_id
    if external_id.strip():
        return fallback_model.strip("/"), external_id.strip()
    raise ProviderError("provider_unavailable")


def _extract_video_url(payload: dict[str, Any]) -> str | None:
    video = payload.get("video")
    if isinstance(video, dict) and isinstance(video.get("url"), str):
        return video["url"]
    if isinstance(video, str) and video.startswith(("http://", "https://")):
        return video
    videos = payload.get("videos")
    if isinstance(videos, list) and videos:
        first = videos[0]
        if isinstance(first, dict) and isinstance(first.get("url"), str):
            return first["url"]
    output = payload.get("output")
    if isinstance(output, dict) and isinstance(output.get("url"), str):
        return output["url"]
    return None


def _extract_progress(payload: dict[str, Any]) -> int:
    raw = payload.get("progress")
    if isinstance(raw, (int, float)):
        scaled = int(raw * 100) if 0 < raw <= 1 else int(raw)
        return max(10, min(95, scaled))
    return 50


class FalProvider:
    """Async adapter for Fal Queue API; copies completed MP4 bytes for private MinIO storage."""

    def __init__(
        self,
        *,
        storage: Storage | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
        retry_delays: tuple[float, ...] = (0.2, 0.5),
    ) -> None:
        s = get_settings()
        self.api_key = s.fal_key.strip()
        self.base_url = s.fal_api_base_url.rstrip("/")
        self.t2v_model = s.fal_t2v_model.strip("/")
        self.i2v_model = s.fal_i2v_model.strip("/")
        self.timeout = s.fal_http_timeout_seconds
        self.max_video_bytes = s.fal_max_video_bytes
        self.storage = storage
        self.transport = transport
        self.retry_delays = retry_delays

    def _require_key(self) -> str:
        if not self.api_key:
            raise ProviderError("provider_unavailable")
        return self.api_key

    def _auth_headers(self, idempotency_key: str | None = None) -> dict[str, str]:
        headers = {
            "Authorization": f"Key {self._require_key()}",
            "Accept": "application/json",
        }
        if idempotency_key:
            headers["X-Idempotency-Key"] = idempotency_key
        return headers

    async def _request_json(
        self,
        method: str,
        url: str,
        *,
        headers: dict[str, str],
        json_body: dict[str, Any] | None = None,
    ) -> tuple[int, dict[str, Any]]:
        attempts = len(self.retry_delays) + 1
        for attempt in range(attempts):
            try:
                async with httpx.AsyncClient(
                    timeout=self.timeout, transport=self.transport
                ) as client:
                    response = await client.request(
                        method, url, headers=headers, json=json_body
                    )
            except httpx.TimeoutException as exc:
                if attempt < len(self.retry_delays):
                    await asyncio.sleep(self.retry_delays[attempt])
                    continue
                raise ProviderError("provider_timeout") from exc
            except httpx.HTTPError as exc:
                if attempt < len(self.retry_delays):
                    await asyncio.sleep(self.retry_delays[attempt])
                    continue
                raise ProviderError("provider_unavailable") from exc

            if response.status_code in TRANSIENT_STATUS_CODES and attempt < len(self.retry_delays):
                await asyncio.sleep(self.retry_delays[attempt])
                continue
            if response.status_code == 422:
                raise ProviderError("generation_rejected")
            if response.status_code >= 400:
                raise ProviderError("provider_unavailable")
            try:
                data = response.json()
            except ValueError as exc:
                raise ProviderError("provider_unavailable") from exc
            if not isinstance(data, dict):
                raise ProviderError("provider_unavailable")
            return response.status_code, data
        raise ProviderError("provider_unavailable")

    async def _download_video(self, url: str) -> bytes:
        if not url.startswith(("http://", "https://")):
            raise ProviderError("provider_unavailable")
        attempts = len(self.retry_delays) + 1
        for attempt in range(attempts):
            try:
                # Never attach FAL_KEY Authorization headers when fetching CDN artifact URLs.
                async with (
                    httpx.AsyncClient(
                        timeout=self.timeout,
                        transport=self.transport,
                        follow_redirects=True,
                    ) as client,
                    client.stream("GET", url) as response,
                ):
                    if (
                        response.status_code in TRANSIENT_STATUS_CODES
                        and attempt < len(self.retry_delays)
                    ):
                        await asyncio.sleep(self.retry_delays[attempt])
                        continue
                    if response.status_code >= 400:
                        raise ProviderError("provider_unavailable")
                    chunks: list[bytes] = []
                    total = 0
                    async for chunk in response.aiter_bytes():
                        total += len(chunk)
                        if total > self.max_video_bytes:
                            raise ProviderError("generation_failed")
                        chunks.append(chunk)
                    content = b"".join(chunks)
                    if not content:
                        raise ProviderError("generation_failed")
                    return content
            except httpx.TimeoutException as exc:
                if attempt < len(self.retry_delays):
                    await asyncio.sleep(self.retry_delays[attempt])
                    continue
                raise ProviderError("provider_timeout") from exc
            except httpx.HTTPError as exc:
                if attempt < len(self.retry_delays):
                    await asyncio.sleep(self.retry_delays[attempt])
                    continue
                raise ProviderError("provider_unavailable") from exc
        raise ProviderError("provider_unavailable")

    async def submit(self, request: VideoRequest) -> Submission:
        self._require_key()
        payload: dict[str, Any] = {"prompt": request.prompt}
        if request.input_image_key:
            model_id = self.i2v_model
            store = self.storage or Storage()
            image_bytes, content_type = store.read_image(request.input_image_key)
            encoded = base64.b64encode(image_bytes).decode("ascii")
            payload["image_url"] = f"data:{content_type};base64,{encoded}"
        else:
            model_id = self.t2v_model

        url = f"{self.base_url}/{model_id}"
        _, data = await self._request_json(
            "POST",
            url,
            headers=self._auth_headers(idempotency_key=request.job_id),
            json_body=payload,
        )
        request_id = data.get("request_id")
        if not isinstance(request_id, str) or not request_id.strip():
            raise ProviderError("provider_unavailable")
        return Submission(external_id=_encode_external_id(model_id, request_id))

    async def poll(self, external_id: str) -> PollResult:
        self._require_key()
        model_id, request_id = _decode_external_id(external_id, self.t2v_model)
        app_base = _app_base_path(model_id)
        status_url = f"{self.base_url}/{app_base}/requests/{request_id}/status"
        _, status_data = await self._request_json(
            "GET", status_url, headers=self._auth_headers()
        )
        raw_status = str(status_data.get("status") or "").upper()
        if raw_status == "IN_QUEUE":
            return PollResult(status="queued", progress=5)
        if raw_status == "IN_PROGRESS":
            return PollResult(status="processing", progress=_extract_progress(status_data))
        if raw_status in {"CANCELED", "CANCELLED"}:
            return PollResult(status="cancelled", progress=0, error_code="generation_failed")
        if raw_status in {"FAILED", "ERROR"}:
            return PollResult(status="failed", progress=0, error_code="generation_failed")
        if raw_status != "COMPLETED":
            raise ProviderError("provider_unavailable")

        result_url = f"{self.base_url}/{app_base}/requests/{request_id}"
        _, result_data = await self._request_json(
            "GET", result_url, headers=self._auth_headers()
        )
        payload = (
            result_data["response"]
            if isinstance(result_data.get("response"), dict)
            else result_data
        )
        video_url = _extract_video_url(payload)
        if not video_url:
            raise ProviderError("generation_failed")
        video_bytes = await self._download_video(video_url)
        return PollResult(status="completed", progress=100, output_bytes=video_bytes)

    async def cancel(self, external_id: str) -> bool:
        if not self.api_key:
            return False
        try:
            model_id, request_id = _decode_external_id(external_id, self.t2v_model)
            app_base = _app_base_path(model_id)
            cancel_url = f"{self.base_url}/{app_base}/requests/{request_id}/cancel"
            async with httpx.AsyncClient(
                timeout=self.timeout, transport=self.transport
            ) as client:
                response = await client.put(cancel_url, headers=self._auth_headers())
            return response.status_code in {200, 202}
        except Exception:
            logger.warning("Fal cancellation request did not succeed")
            return False
