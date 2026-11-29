from datetime import UTC, datetime, timedelta

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

from app.config import get_settings

PRESIGN_SECONDS = 900
MIME_MAGIC = {
    "image/jpeg": b"\xff\xd8\xff",
    "image/png": b"\x89PNG\r\n\x1a\n",
    "image/webp": b"RIFF",
}


class Storage:
    def __init__(self) -> None:
        s = get_settings()
        self.bucket = s.minio_bucket
        scheme = "https" if s.minio_secure else "http"
        args = {
            "aws_access_key_id": s.minio_access_key,
            "aws_secret_access_key": s.minio_secret_key,
            "region_name": "us-east-1",
            "config": Config(signature_version="s3v4", s3={"addressing_style": "path"}),
        }
        self.internal = boto3.client("s3", endpoint_url=f"{scheme}://{s.minio_endpoint}", **args)
        self.public = boto3.client(
            "s3", endpoint_url=f"{scheme}://{s.minio_public_endpoint}", **args
        )

    def ensure_bucket(self) -> None:
        try:
            self.internal.head_bucket(Bucket=self.bucket)
        except ClientError as exc:
            if exc.response["Error"]["Code"] not in ("404", "NoSuchBucket"):
                raise
            self.internal.create_bucket(Bucket=self.bucket)

    def presign_upload(self, key: str, content_type: str) -> tuple[str, datetime]:
        self.ensure_bucket()
        url = self.public.generate_presigned_url(
            "put_object",
            Params={"Bucket": self.bucket, "Key": key, "ContentType": content_type},
            ExpiresIn=PRESIGN_SECONDS,
        )
        return url, datetime.now(UTC) + timedelta(seconds=PRESIGN_SECONDS)

    def presign_download(self, key: str) -> tuple[str, datetime]:
        url = self.public.generate_presigned_url(
            "get_object", Params={"Bucket": self.bucket, "Key": key}, ExpiresIn=PRESIGN_SECONDS
        )
        return url, datetime.now(UTC) + timedelta(seconds=PRESIGN_SECONDS)

    def verify_image(self, key: str, content_type: str, size_bytes: int) -> bool:
        try:
            stat = self.internal.head_object(Bucket=self.bucket, Key=key)
            if stat["ContentLength"] != size_bytes or stat["ContentType"] != content_type:
                return False
            response = self.internal.get_object(Bucket=self.bucket, Key=key, Range="bytes=0-15")
            try:
                head = response["Body"].read(16)
            finally:
                response["Body"].close()
            if not head.startswith(MIME_MAGIC[content_type]):
                return False
            return content_type != "image/webp" or head[8:12] == b"WEBP"
        except ClientError:
            return False

    def read_image(self, key: str) -> tuple[bytes, str]:
        try:
            response = self.internal.get_object(Bucket=self.bucket, Key=key)
            try:
                content = response["Body"].read()
            finally:
                response["Body"].close()
            content_type = response.get("ContentType") or "application/octet-stream"
            return content, content_type
        except ClientError as exc:
            raise ValueError("input image unavailable") from exc

    def save_video(self, key: str, content: bytes) -> None:
        self.ensure_bucket()
        self.internal.put_object(Bucket=self.bucket, Key=key, Body=content, ContentType="video/mp4")
