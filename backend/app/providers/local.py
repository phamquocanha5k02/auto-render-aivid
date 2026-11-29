import contextlib
import ctypes
import json
import logging
import os
import re
import shutil
import signal
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

from redis import Redis

from app.config import get_settings
from app.providers.base import PollResult, ProviderError, Submission, VideoRequest
from app.rate_limit import redis_client
from app.storage import Storage

logger = logging.getLogger(__name__)
SAFE_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{1,128}$")
_PROCESSES: dict[str, subprocess.Popen[bytes]] = {}
MIME_SUFFIX = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}


def _validate_task_id(external_id: str) -> str:
    cleaned = external_id.strip()
    if not SAFE_ID_PATTERN.fullmatch(cleaned):
        raise ProviderError("provider_unavailable")
    return cleaned


def _os_pid_alive(pid: int) -> bool:
    if pid <= 0:
        return False
    if os.name == "nt":
        handle = ctypes.windll.kernel32.OpenProcess(0x1000, False, pid)
        if not handle:
            return False
        try:
            exit_code = ctypes.c_ulong()
            ok = ctypes.windll.kernel32.GetExitCodeProcess(handle, ctypes.byref(exit_code))
            return bool(ok and exit_code.value == 259)
        finally:
            ctypes.windll.kernel32.CloseHandle(handle)
    try:
        os.kill(pid, 0)
        return True
    except ProcessLookupError:
        return False
    except PermissionError:
        return True


def _check_process(external_id: str, pid: int | None) -> tuple[bool, int | None]:
    proc = _PROCESSES.get(external_id)
    if proc is not None:
        rc = proc.poll()
        if rc is None:
            return True, None
        _PROCESSES.pop(external_id, None)
        return False, rc
    if pid is None:
        return False, None
    return _os_pid_alive(pid), None


def _kill_process(external_id: str, pid: int | None) -> None:
    proc = _PROCESSES.pop(external_id, None)
    if proc is not None:
        try:
            proc.kill()
            proc.wait(timeout=2)
        except Exception:
            logger.warning("Could not wait for terminated local runner %s", external_id)
        return
    if pid and pid > 0:
        sig = signal.SIGTERM if os.name == "nt" else signal.SIGKILL
        with contextlib.suppress(OSError):
            os.kill(pid, sig)


class LocalDiffusersProvider:
    """Out-of-process local inference adapter with Redis GPU concurrency slots & temp cleanup."""

    def __init__(
        self,
        *,
        storage: Storage | None = None,
        redis: Redis | Any | None = None,
        work_dir: Path | None = None,
        stub_options: dict[str, Any] | None = None,
    ) -> None:
        s = get_settings()
        self.backend = s.local_backend.strip().lower()
        self.device = s.local_device.strip().lower()
        self.t2v_model = s.local_t2v_model.strip()
        self.i2v_model = s.local_i2v_model.strip()
        self.max_concurrency = max(1, s.local_max_concurrency)
        self.steps = max(1, s.local_inference_steps)
        self.timeout_seconds = max(5, s.local_inference_timeout_seconds)
        self.work_dir = (work_dir or Path(s.local_work_dir)).resolve()
        self.storage = storage
        self._redis = redis
        self.stub_options = stub_options or {}

    def _client(self) -> Any:
        return self._redis if self._redis is not None else redis_client()

    def _task_dir(self, external_id: str) -> Path:
        safe_id = _validate_task_id(external_id)
        target = (self.work_dir / safe_id).resolve()
        if target.parent != self.work_dir:
            raise ProviderError("provider_unavailable")
        return target

    def _read_state(self, task_dir: Path) -> dict[str, Any] | None:
        state_file = task_dir / "state.json"
        if not state_file.exists():
            return None
        try:
            data = json.loads(state_file.read_text(encoding="utf-8"))
            return data if isinstance(data, dict) else None
        except (OSError, ValueError):
            return None

    def _write_state(self, task_dir: Path, payload: dict[str, Any]) -> None:
        state_file = task_dir / "state.json"
        tmp_file = task_dir / f"state.host.{os.getpid()}.tmp"
        existing = self._read_state(task_dir) or {}
        existing.update(payload)
        tmp_file.write_text(json.dumps(existing), encoding="utf-8")
        os.replace(tmp_file, state_file)

    def _acquire_slot(self, external_id: str) -> int | None:
        lease_ttl = self.timeout_seconds + 60
        client = self._client()
        for slot in range(self.max_concurrency):
            key = f"local:gpu_slot:{slot}"
            if client.set(key, external_id, nx=True, ex=lease_ttl):
                return slot
            holder = client.get(key)
            if holder == external_id:
                return slot
        return None

    def _release_slot(self, external_id: str, slot: int | None) -> None:
        client = self._client()
        candidates = [slot] if slot is not None else list(range(self.max_concurrency))
        for idx in candidates:
            if idx is None:
                continue
            key = f"local:gpu_slot:{idx}"
            try:
                if client.get(key) == external_id:
                    client.delete(key)
            except Exception:
                logger.warning("Failed releasing local GPU slot %s", idx)

    def _cleanup(self, external_id: str, task_dir: Path, slot: int | None) -> None:
        self._release_slot(external_id, slot)
        _PROCESSES.pop(external_id, None)
        shutil.rmtree(task_dir, ignore_errors=True)

    def _spawn_runner(self, external_id: str, task_dir: Path, slot: int) -> None:
        backend_root = Path(__file__).resolve().parents[2]
        env = os.environ.copy()
        existing_py = env.get("PYTHONPATH", "")
        env["PYTHONPATH"] = (
            f"{backend_root}{os.pathsep}{existing_py}" if existing_py else str(backend_root)
        )
        proc = subprocess.Popen(
            [sys.executable, "-m", "app.providers.local_runner", str(task_dir)],
            cwd=str(backend_root),
            env=env,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        _PROCESSES[external_id] = proc
        self._write_state(
            task_dir,
            {
                "status": "processing",
                "progress": 5,
                "pid": proc.pid,
                "slot": slot,
                "started_at": time.time(),
            },
        )

    async def submit(self, request: VideoRequest) -> Submission:
        external_id = _validate_task_id(request.job_id)
        self.work_dir.mkdir(parents=True, exist_ok=True)
        task_dir = self._task_dir(external_id)
        shutil.rmtree(task_dir, ignore_errors=True)
        task_dir.mkdir(parents=True, exist_ok=True)

        input_filename: str | None = None
        if request.input_image_key:
            model_id = self.i2v_model
            store = self.storage or Storage()
            image_bytes, content_type = store.read_image(request.input_image_key)
            ext = MIME_SUFFIX.get(content_type, "img")
            input_filename = f"input.{ext}"
            (task_dir / input_filename).write_bytes(image_bytes)
        else:
            model_id = self.t2v_model

        spec: dict[str, Any] = {
            "job_id": external_id,
            "backend": self.backend,
            "device": self.device,
            "model_id": model_id,
            "prompt": request.prompt,
            "input_file": input_filename,
            "steps": self.steps,
            **self.stub_options,
        }
        (task_dir / "request.json").write_text(json.dumps(spec), encoding="utf-8")
        now = time.time()
        self._write_state(
            task_dir,
            {
                "status": "queued",
                "progress": 2,
                "pid": None,
                "slot": None,
                "submitted_at": now,
            },
        )
        slot = self._acquire_slot(external_id)
        if slot is not None:
            try:
                self._spawn_runner(external_id, task_dir, slot)
            except Exception as exc:
                self._cleanup(external_id, task_dir, slot)
                raise ProviderError("provider_unavailable") from exc
        return Submission(external_id=external_id)

    async def poll(self, external_id: str) -> PollResult:
        safe_id = _validate_task_id(external_id)
        task_dir = self._task_dir(safe_id)
        state = self._read_state(task_dir)
        if state is None:
            raise ProviderError("provider_unavailable")

        slot = state.get("slot") if isinstance(state.get("slot"), int) else None
        pid = state.get("pid") if isinstance(state.get("pid"), int) else None

        if (task_dir / "cancel.flag").exists():
            _kill_process(safe_id, pid)
            self._cleanup(safe_id, task_dir, slot)
            return PollResult(status="cancelled", progress=0, error_code="generation_failed")

        started_ref = float(state.get("started_at") or state.get("submitted_at") or time.time())
        if time.time() - started_ref > self.timeout_seconds:
            _kill_process(safe_id, pid)
            self._cleanup(safe_id, task_dir, slot)
            raise ProviderError("provider_timeout")

        status = str(state.get("status") or "queued")
        if status == "queued":
            acquired = self._acquire_slot(safe_id)
            if acquired is None:
                return PollResult(status="queued", progress=2)
            try:
                self._spawn_runner(safe_id, task_dir, acquired)
            except Exception as exc:
                self._cleanup(safe_id, task_dir, acquired)
                raise ProviderError("provider_unavailable") from exc
            return PollResult(status="processing", progress=5)

        if status == "processing":
            alive, exit_code = _check_process(safe_id, pid)
            if alive:
                pct = max(5, min(95, int(state.get("progress") or 5)))
                return PollResult(status="processing", progress=pct)
            # Process finished between our first state read and PID check; re-read state once.
            state = self._read_state(task_dir) or state
            status = str(state.get("status") or "processing")
            if status == "processing":
                self._cleanup(safe_id, task_dir, slot)
                if exit_code in (-9, 137):
                    raise ProviderError("provider_oom")
                raise ProviderError("provider_unavailable")

        if status == "cancelled":
            self._cleanup(safe_id, task_dir, slot)
            return PollResult(status="cancelled", progress=0, error_code="generation_failed")

        if status == "failed":
            error_code = str(state.get("error_code") or "generation_failed")
            self._cleanup(safe_id, task_dir, slot)
            raise ProviderError(error_code)

        if status == "completed":
            try:
                if (task_dir / "cancel.flag").exists():
                    return PollResult(
                        status="cancelled", progress=0, error_code="generation_failed"
                    )
                output_file = task_dir / "output.mp4"
                if not output_file.exists():
                    raise ProviderError("generation_failed")
                video_bytes = output_file.read_bytes()
                if not video_bytes:
                    raise ProviderError("generation_failed")
                return PollResult(status="completed", progress=100, output_bytes=video_bytes)
            finally:
                self._cleanup(safe_id, task_dir, slot)

        self._cleanup(safe_id, task_dir, slot)
        raise ProviderError("provider_unavailable")

    async def cancel(self, external_id: str) -> bool:
        try:
            safe_id = _validate_task_id(external_id)
            task_dir = self._task_dir(safe_id)
        except ProviderError:
            return False
        if not task_dir.exists():
            self._release_slot(external_id.strip(), None)
            return False
        state = self._read_state(task_dir) or {}
        status = str(state.get("status") or "")
        slot = state.get("slot") if isinstance(state.get("slot"), int) else None
        pid = state.get("pid") if isinstance(state.get("pid"), int) else None
        if status in {"completed", "failed", "cancelled"}:
            self._cleanup(safe_id, task_dir, slot)
            return False
        with contextlib.suppress(OSError):
            (task_dir / "cancel.flag").write_text("1", encoding="utf-8")
        _kill_process(safe_id, pid)
        self._cleanup(safe_id, task_dir, slot)
        return True
