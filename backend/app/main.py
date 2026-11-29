from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import admin, auth, credits, events, jobs, uploads
from app.config import get_settings

app = FastAPI(title="AI Video Studio API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[get_settings().cors_origin],
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(auth.router, prefix="/api/v1")
app.include_router(uploads.router, prefix="/api/v1")
app.include_router(jobs.router, prefix="/api/v1")
app.include_router(events.router, prefix="/api/v1")
app.include_router(credits.router, prefix="/api/v1")
app.include_router(admin.router, prefix="/api/v1")


@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException) -> JSONResponse:
    detail = (
        exc.detail
        if isinstance(exc.detail, dict)
        else {"code": "internal_error", "message": "Có lỗi xảy ra."}
    )
    return JSONResponse(status_code=exc.status_code, content={"error": detail}, headers=exc.headers)


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
    if request.url.path == "/api/v1/uploads/images/presign":
        for error in exc.errors():
            if error["loc"] == ("body", "size_bytes") and error["type"] == "less_than_equal":
                return JSONResponse(
                    status_code=413,
                    content={"error": {"code": "payload_too_large", "message": "Ảnh quá lớn."}},
                )
            if error["loc"] == ("body", "content_type") and error["type"] == "literal_error":
                return JSONResponse(
                    status_code=415,
                    content={
                        "error": {
                            "code": "unsupported_media_type",
                            "message": "Định dạng ảnh không hỗ trợ.",
                        }
                    },
                )
    return JSONResponse(
        status_code=422,
        content={"error": {"code": "validation_error", "message": "Dữ liệu không hợp lệ."}},
    )


@app.exception_handler(Exception)
async def unexpected_error(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(
        status_code=500, content={"error": {"code": "internal_error", "message": "Có lỗi xảy ra."}}
    )
