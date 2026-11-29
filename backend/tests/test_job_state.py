import pytest

from app.services.job_state import next_state


@pytest.mark.parametrize(
    ("current", "target", "progress", "expected"),
    [
        ("queued", "processing", 10, 10),
        ("processing", "processing", 60, 60),
        ("processing", "completed", 80, 100),
        ("queued", "cancelled", 0, 0),
    ],
)
def test_valid_transition_preserves_or_advances_progress(current, target, progress, expected):
    assert next_state(current, target, 0, progress) == expected


@pytest.mark.parametrize(
    ("current", "target", "old", "new"),
    [
        ("completed", "processing", 100, 50),
        ("cancelled", "completed", 40, 100),
        ("failed", "processing", 20, 30),
        ("queued", "completed", 0, 100),
        ("processing", "processing", 70, 60),
    ],
)
def test_invalid_or_late_transition_is_rejected(current, target, old, new):
    with pytest.raises(ValueError):
        next_state(current, target, old, new)
