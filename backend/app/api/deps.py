import os
from fastapi import APIRouter, Depends, Request, Response, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.core.config import get_settings
from app.core.database import get_db
from app.core.exceptions import ForbiddenError, UnauthorizedError
from app.core.security import decode_access_token
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False)

async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    if not credentials or credentials.scheme.lower() != "bearer":
        raise UnauthorizedError("Потрібна авторизація")

    try:
        payload = decode_access_token(credentials.credentials)
        user_id = payload.get("sub")
        if not user_id:
            raise UnauthorizedError("Недійсний токен доступу")
    except jwt.PyJWTError as exc:
        raise UnauthorizedError("Недійсний або прострочений токен доступу") from exc

    user = await db.scalar(
        select(User).options(joinedload(User.role)).where(User.id == user_id)
    )
    if not user or not user.is_active or user.deleted_at is not None:
        raise UnauthorizedError("Користувач неактивний або видалений")
    return user

async def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User | None:
    if not credentials or credentials.scheme.lower() != "bearer":
        return None
    try:
        payload = decode_access_token(credentials.credentials)
        user_id = payload.get("sub")
        if not user_id:
            return None
    except jwt.PyJWTError:
        return None

    user = await db.scalar(
        select(User).options(joinedload(User.role)).where(User.id == user_id)
    )
    if not user or not user.is_active or user.deleted_at is not None:
        return None
    return user

def require_roles(*allowed_roles: str):
    async def _dependency(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role.code not in allowed_roles:
            raise ForbiddenError("Недостатньо прав для виконання цієї дії")
        return current_user

    return _dependency

def verify_cookie_origin(request: Request) -> None:
    origin = request.headers.get("origin")
    if not origin:
        return
    settings = get_settings()
    if origin in settings.cors_origins_list:
        return
    req_host = request.headers.get("x-forwarded-host") or request.headers.get("host")
    req_proto = request.headers.get("x-forwarded-proto") or request.url.scheme or "https"
    if req_host and origin == f"{req_proto}://{req_host}":
        return
    raise ForbiddenError("Недозволене джерело запиту (Origin)")

def set_refresh_cookie(response: Response, raw_refresh_token: str) -> None:
    settings = get_settings()
    response.set_cookie(
        key="refresh_token",
        value=raw_refresh_token,
        httponly=True,
        secure=settings.is_production or bool(os.environ.get("VERCEL")),
        samesite="lax",
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60,
        path="/api/v1/auth",
    )

def clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(key="refresh_token", path="/api/v1/auth")
