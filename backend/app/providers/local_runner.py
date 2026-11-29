import json
import os
import shutil
import sys
import time
from pathlib import Path
from typing import Any

MINIMAL_FTYP_MP4 = (
    b"\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom"
    b"\x00\x00\x00\x08mdat"
)


class CancelledRunError(Exception):
    pass


def _write_state(task_dir: Path, payload: dict[str, Any]) -> None:
    if not task_dir.exists():
        return
    state_file = task_dir / "state.json"
    tmp_file = task_dir / f"state.{os.getpid()}.tmp"
    current: dict[str, Any] = {}
    if state_file.exists():
        try:
            current = json.loads(state_file.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            current = {}
    current.update(payload)
    tmp_file.write_text(json.dumps(current), encoding="utf-8")
    os.replace(tmp_file, state_file)


def _check_cancelled(task_dir: Path) -> None:
    if (task_dir / "cancel.flag").exists() or not task_dir.exists():
        raise CancelledRunError


def _is_oom_error(exc: BaseException) -> bool:
    if isinstance(exc, MemoryError):
        return True
    cls_name = type(exc).__name__.lower()
    msg = str(exc).lower()
    return "outofmemory" in cls_name or "out of memory" in msg or "cuda error: out of memory" in msg


def _run_stub(task_dir: Path, spec: dict[str, Any]) -> None:
    steps = max(1, int(spec.get("steps", 4)))
    step_delay = float(spec.get("stub_step_delay", 0.02))
    if spec.get("simulate_oom"):
        raise MemoryError("CUDA out of memory")
    if spec.get("simulate_error"):
        raise RuntimeError("pipeline execution failed")

    for idx in range(1, steps + 1):
        _check_cancelled(task_dir)
        time.sleep(step_delay)
        _check_cancelled(task_dir)
        pct = max(10, min(95, int((idx / steps) * 90)))
        _write_state(task_dir, {"status": "processing", "progress": pct})

    _check_cancelled(task_dir)
    fixture = Path(__file__).with_name("mock.mp4")
    output_path = task_dir / "output.mp4"
    if fixture.exists():
        shutil.copyfile(fixture, output_path)
    else:
        output_path.write_bytes(MINIMAL_FTYP_MP4)


def _resolve_device(requested: str, torch_mod: Any) -> str:
    if requested == "auto":
        return "cuda" if torch_mod.cuda.is_available() else "cpu"
    if requested == "cuda" and not torch_mod.cuda.is_available():
        raise MemoryError("CUDA out of memory or unavailable")
    return requested


def _run_diffusers(task_dir: Path, spec: dict[str, Any]) -> None:
    try:
        import torch
        from diffusers import DiffusionPipeline
        from diffusers.utils import export_to_video
    except ImportError as exc:
        raise RuntimeError("diffusers runtime dependencies are not installed") from exc

    device = _resolve_device(str(spec.get("device", "auto")), torch)
    dtype = torch.float16 if device == "cuda" else torch.float32
    model_id = str(spec["model_id"])
    steps = max(1, int(spec.get("steps", 20)))

    _check_cancelled(task_dir)
    _write_state(task_dir, {"status": "processing", "progress": 10})

    pipe = DiffusionPipeline.from_pretrained(model_id, torch_dtype=dtype)
    if device == "cuda" and hasattr(pipe, "enable_model_cpu_offload"):
        pipe.enable_model_cpu_offload()
    else:
        pipe.to(device)
    if hasattr(pipe, "vae") and hasattr(pipe.vae, "enable_slicing"):
        pipe.vae.enable_slicing()

    def on_step(pipeline: Any, step_index: int, timestep: Any, callback_kwargs: dict[str, Any]):
        _check_cancelled(task_dir)
        pct = max(15, min(95, 10 + int(((step_index + 1) / steps) * 85)))
        _write_state(task_dir, {"status": "processing", "progress": pct})
        return callback_kwargs

    kwargs: dict[str, Any] = {
        "prompt": str(spec["prompt"]),
        "num_inference_steps": steps,
        "callback_on_step_end": on_step,
    }
    input_file = spec.get("input_file")
    if input_file:
        from PIL import Image

        with Image.open(task_dir / str(input_file)) as img:
            kwargs["image"] = img.convert("RGB")

    result = pipe(**kwargs)
    _check_cancelled(task_dir)
    frames = result.frames[0]
    tmp_video = task_dir / "render_tmp.mp4"
    export_to_video(frames, str(tmp_video), fps=8)
    _check_cancelled(task_dir)
    os.replace(tmp_video, task_dir / "output.mp4")


def main(argv: list[str] | None = None) -> int:
    args = argv if argv is not None else sys.argv[1:]
    if len(args) != 1:
        return 2
    task_dir = Path(args[0]).resolve()
    req_file = task_dir / "request.json"
    if not req_file.exists():
        return 2
    try:
        spec = json.loads(req_file.read_text(encoding="utf-8"))
        _check_cancelled(task_dir)
        backend = str(spec.get("backend", "diffusers")).lower()
        if backend == "stub":
            _run_stub(task_dir, spec)
        elif backend == "diffusers":
            _run_diffusers(task_dir, spec)
        else:
            _write_state(
                task_dir, {"status": "failed", "error_code": "provider_unavailable"}
            )
            return 1
        _check_cancelled(task_dir)
        if not (task_dir / "output.mp4").exists():
            _write_state(task_dir, {"status": "failed", "error_code": "generation_failed"})
            return 1
        _write_state(task_dir, {"status": "completed", "progress": 100})
        return 0
    except CancelledRunError:
        _write_state(task_dir, {"status": "cancelled", "error_code": "generation_failed"})
        return 0
    except BaseException as exc:
        code = "provider_oom" if _is_oom_error(exc) else "generation_failed"
        if isinstance(exc, RuntimeError) and "not installed" in str(exc):
            code = "provider_unavailable"
        _write_state(task_dir, {"status": "failed", "error_code": code})
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
