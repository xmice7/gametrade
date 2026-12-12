from fastapi import APIRouter, Cookie, Depends, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import clear_refresh_cookie, set_refresh_cookie, verify_cookie_origin
from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import rate_limit_auth
from app.schemas.auth import (
    AuthConfigResponse,
    AuthTokenResponse,
    ForgotPasswordRequest,
    GoogleAuthRequest,
    LoginRequest,
    MessageResponse,
    RegisterRequest,
    ResetPasswordRequest,
    UserPublic,
    VerifyEmailRequest,
)
from app.services.auth_service import AuthService

router = APIRouter(prefix="/auth", tags=["Auth"])

@router.post(
    "/register",
    response_model=UserPublic,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit_auth("register", max_requests=10, window_seconds=60))],
)
async def register(payload: RegisterRequest, db: AsyncSession = Depends(get_db)):
    svc = AuthService(db)
    user, _ = await svc.register(payload)
    return user

@router.post("/verify-email", response_model=MessageResponse)
async def verify_email(payload: VerifyEmailRequest, db: AsyncSession = Depends(get_db)):
    svc = AuthService(db)
    await svc.verify_email(payload.token)
    return MessageResponse(message="Електронну пошту успішно підтверджено")

@router.get("/config", response_model=AuthConfigResponse)
async def get_auth_config():
    settings = get_settings()
    return AuthConfigResponse(google_client_id=settings.GOOGLE_CLIENT_ID.strip() or None)

@router.post(
    "/login",
    response_model=AuthTokenResponse,
    dependencies=[Depends(rate_limit_auth("login", max_requests=10, window_seconds=60))],
)
async def login(payload: LoginRequest, response: Response, db: AsyncSession = Depends(get_db)):
    svc = AuthService(db)
    token_resp, raw_refresh = await svc.login(payload)
    set_refresh_cookie(response, raw_refresh)
    return token_resp

@router.post(
    "/google",
    response_model=AuthTokenResponse,
    dependencies=[Depends(rate_limit_auth("google_login", max_requests=15, window_seconds=60))],
)
async def login_with_google(
    payload: GoogleAuthRequest,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    svc = AuthService(db)
    token_resp, raw_refresh = await svc.login_with_google(payload.credential)
    set_refresh_cookie(response, raw_refresh)
    return token_resp

@router.post("/refresh", response_model=AuthTokenResponse)
async def refresh_tokens(
    request: Request,
    response: Response,
    refresh_token: str | None = Cookie(default=None),
    db: AsyncSession = Depends(get_db),
):
    verify_cookie_origin(request)
    svc = AuthService(db)
    token_resp, new_refresh = await svc.refresh(refresh_token)
    set_refresh_cookie(response, new_refresh)
    return token_resp

@router.post("/logout", response_model=MessageResponse)
async def logout(
    request: Request,
    response: Response,
    refresh_token: str | None = Cookie(default=None),
    db: AsyncSession = Depends(get_db),
):
    verify_cookie_origin(request)
    svc = AuthService(db)
    await svc.logout(refresh_token)
    clear_refresh_cookie(response)
    return MessageResponse(message="Вихід виконано успішно")

@router.post(
    "/forgot-password",
    response_model=MessageResponse,
    dependencies=[Depends(rate_limit_auth("forgot_password", max_requests=5, window_seconds=60))],
)
async def forgot_password(payload: ForgotPasswordRequest, db: AsyncSession = Depends(get_db)):
    svc = AuthService(db)
    await svc.forgot_password(payload.email)
    return MessageResponse(
        message="Якщо акаунт із таким email існує, інструкції для скидання пароля надіслано."
    )

@router.post(
    "/reset-password",
    response_model=MessageResponse,
    dependencies=[Depends(rate_limit_auth("reset_password", max_requests=5, window_seconds=60))],
)
async def reset_password(payload: ResetPasswordRequest, db: AsyncSession = Depends(get_db)):
    svc = AuthService(db)
    await svc.reset_password(payload)
    return MessageResponse(message="Пароль успішно змінено")
