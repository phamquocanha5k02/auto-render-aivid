from app.config import get_settings
from app.providers.base import VideoProvider
from app.providers.fal import FalProvider
from app.providers.local import LocalDiffusersProvider
from app.providers.mock import MockProvider


def get_provider(name: str | None = None) -> VideoProvider:
    selected = name or get_settings().video_provider
    if selected == "mock":
        return MockProvider()
    if selected == "fal":
        return FalProvider()
    if selected == "local":
        return LocalDiffusersProvider()
    raise ValueError(f"Unsupported video provider: {selected}")
