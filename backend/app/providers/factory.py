from app.config import get_settings
from app.providers.base import VideoProvider
from app.providers.mock import MockProvider


def get_provider(name: str | None = None) -> VideoProvider:
    selected = name or get_settings().video_provider
    if selected == "mock":
        return MockProvider()
    raise ValueError(f"Provider {selected} is not available in this phase")
