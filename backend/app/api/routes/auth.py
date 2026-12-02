"""Authentication API routes."""

from datetime import datetime, timedelta, timezone

import secrets
from hashlib import sha256

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.core import security
from backend.app.core.config import settings
from backend.app.core.rate_limit import limiter, limiter_key
from backend.app.db.session import SessionLocal
from backend.app.models.password_reset_token import PasswordResetToken
from backend.app.models.user import User
from backend.app.api.deps import get_db, get_current_user
from backend.app.schemas.user import (
    LoginRequest,
    LoginResponse,
    PasswordResetConfirm,
    PasswordResetRequest,
    UserCreate,
    UserRead,
)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=UserRead, status_code=201)
async def register(request: Request, payload: UserCreate, db: Session = Depends(get_db)) -> UserRead:
    limiter.check(limiter_key(request))

    email = payload.email.strip().lower()
    existing = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")

    user = User(
        email=email,
        password_hash=security.hash_password(payload.password),
        display_name=payload.display_name,
        timezone="UTC",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    return UserRead(
        id=user.id,
        email=user.email,
        display_name=user.display_name,
        timezone=user.timezone,
        created_at=user.created_at,
        updated_at=user.updated_at,
    )


@router.post("/login", response_model=LoginResponse)
async def login(request: Request, payload: LoginRequest, response: Response, db: Session = Depends(get_db)) -> LoginResponse:
    limiter.check(limiter_key(request))

    user = db.execute(select(User).where(User.email == payload.email.strip().lower())).scalar_one_or_none()
    if user is None or not security.verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")

    token = security.create_access_token(str(user.id))
    response.set_cookie(
        key="access_token",
        value=token,
        httponly=True,
        secure=(settings.environment == "production"),
        samesite="lax",
        max_age=int(security.ACCESS_TOKEN_EXPIRE_MINUTES * 60),
        path="/api/v1/auth",
    )

    return LoginResponse(
        user=UserRead(
            id=user.id,
            email=user.email,
            display_name=user.display_name,
            timezone=user.timezone,
            created_at=user.created_at,
            updated_at=user.updated_at,
        ),
        access_token=token,
        token_type="bearer",
    )


@router.post("/logout")
async def logout(response: Response) -> dict:
    response.delete_cookie(key="access_token", path="/api/v1/auth")
    return {"detail": "Logged out"}


@router.get("/me", response_model=UserRead)
async def me(user: User = Depends(get_current_user)) -> UserRead:
    return UserRead(
        id=user.id,
        email=user.email,
        display_name=user.display_name,
        timezone=user.timezone,
        created_at=user.created_at,
        updated_at=user.updated_at,
    )


@router.post("/forgot-password")
async def forgot_password(request: Request, payload: PasswordResetRequest, db: Session = Depends(get_db)) -> dict:
    limiter.check(limiter_key(request))

    user = db.execute(select(User).where(User.email == payload.email.strip().lower())).scalar_one_or_none()
    reset_token: str | None = None
    if user is not None:
        raw_token = secrets.token_urlsafe(32)
        reset_token = raw_token
        token_hash = sha256(raw_token.encode("utf-8")).hexdigest()
        db.add(
            PasswordResetToken(
                user_id=user.id,
                token_hash=token_hash,
                expires_at=datetime.now(timezone.utc) + timedelta(minutes=30),
            )
        )
        db.commit()

    response: dict = {"detail": "If the account exists, a password reset email has been sent."}
    if settings.environment == "development" and reset_token is not None:
        response["reset_token"] = reset_token
    return response


@router.post("/reset-password")
async def reset_password(request: Request, payload: PasswordResetConfirm, db: Session = Depends(get_db)) -> dict:
    limiter.check(limiter_key(request))

    token_hash = sha256(payload.token.encode("utf-8")).hexdigest()
    token_record = db.execute(select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash)).scalar_one_or_none()
    expires_at = token_record.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if token_record is None or token_record.used_at is not None or expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired reset token")

    user = db.get(User, token_record.user_id)
    user.password_hash = security.hash_password(payload.new_password)
    token_record.used_at = datetime.now(timezone.utc)
    db.commit()

    return {"detail": "Password reset successfully"}
