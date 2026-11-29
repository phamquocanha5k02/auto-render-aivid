from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import current_user, hash_password, issue_token, verify_password
from app.config import get_settings
from app.db import get_db
from app.errors import api_error
from app.models import User
from app.rate_limit import limit_auth
from app.schemas import LoginRequest, RegisterRequest, TokenResponse, UserResponse

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post(
    "/register", response_model=UserResponse, status_code=201, dependencies=[Depends(limit_auth)]
)
def register(body: RegisterRequest, db: Session = Depends(get_db)) -> User:
    email = str(body.email).lower()
    if db.scalar(select(User).where(User.email == email)):
        raise api_error(409, "conflict", "Email đã tồn tại.")
    settings = get_settings()
    admin_allowlist = {
        entry.strip().lower() for entry in settings.admin_emails.split(",") if entry.strip()
    }
    user = User(
        email=email,
        password_hash=hash_password(body.password),
        role="admin" if email in admin_allowlist else "user",
        credits_balance=settings.initial_credits,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.post("/login", response_model=TokenResponse, dependencies=[Depends(limit_auth)])
def login(body: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user = db.scalar(select(User).where(User.email == str(body.email).lower()))
    if user is None or not verify_password(user.password_hash, body.password):
        raise api_error(401, "invalid_credentials", "Thông tin đăng nhập không đúng.")
    return TokenResponse(
        access_token=issue_token(user.id), expires_in=get_settings().jwt_ttl_seconds
    )


@router.get("/me", response_model=UserResponse)
def me(user: User = Depends(current_user)) -> User:
    return user
