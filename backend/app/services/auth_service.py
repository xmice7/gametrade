from datetime import datetime, timedelta, timezone
import re
import uuid

import httpx
from sqlalchemy import func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.core.config import get_settings
from app.core.email import email_service
from app.core.exceptions import (
    BadRequestError,
    ConflictError,
    ForbiddenError,
    NotFoundError,
    UnauthorizedError,
)
from app.core.security import (
    create_access_token,
    generate_opaque_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.models.communication import Message, Notification, Review
from app.models.order import Order
from app.models.user import AuthActionToken, RefreshToken, Role, User
from app.schemas.auth import (
    AuthTokenResponse,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    UserPublic,
)

def compute_user_badge(email: str | None) -> str | None:
    if email and email.strip().lower() == "korglosa@gmail.com":
        return "Dev"
    return None

def to_user_public(user: User) -> UserPublic:
    return UserPublic(
        id=user.id,
        email=user.email,
        username=user.username,
        role=user.role.code,
        badge=compute_user_badge(user.email),
        avatar_url=user.avatar_url,
        is_email_verified=user.is_email_verified,
        is_active=user.is_active,
        created_at=user.created_at,
    )

class AuthService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.settings = get_settings()

    async def register(self, payload: RegisterRequest) -> tuple[UserPublic, str]:
        email_norm = payload.email.strip().lower()
        existing_email = await self.db.scalar(select(User).where(User.email == email_norm))
        if existing_email:
            raise ConflictError("Користувач із таким email уже зареєстрований")
        existing_name = await self.db.scalar(select(User).where(User.username == payload.username))
        if existing_name:
            raise ConflictError("Такий нікнейм уже зайнятий")

        customer_role = await self.db.scalar(select(Role).where(Role.code == "customer"))
        if not customer_role:
            raise BadRequestError("Роль customer не налаштована в базі даних")

        user = User(
            role_id=customer_role.id,
            email=email_norm,
            username=payload.username,
            password_hash=hash_password(payload.password),
            is_email_verified=False,
            is_active=True,
        )
        self.db.add(user)
        await self.db.flush()

        raw_verify_token = generate_opaque_token()
        action_token = AuthActionToken(
            user_id=user.id,
            action_type="email_verify",
            token_hash=hash_token(raw_verify_token),
            expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
        )
        self.db.add(action_token)
        await self.db.commit()

        loaded = await self.db.scalar(
            select(User).options(joinedload(User.role)).where(User.id == user.id)
        )
        assert loaded is not None

        verify_link = f"{self.settings.FRONTEND_URL}/verify-email?token={raw_verify_token}"
        email_service.send(
            to_email=loaded.email,
            subject="GameTrade: підтвердження електронної пошти",
            body=(
                f"Вітаємо, {loaded.username}!\n\n"
                f"Для підтвердження акаунта перейдіть за посиланням:\n{verify_link}\n\n"
                f"Токен дійсний 24 години."
            ),
        )
        return to_user_public(loaded), raw_verify_token

    async def verify_email(self, raw_token: str) -> None:
        token_digest = hash_token(raw_token)
        now = datetime.now(timezone.utc)
        action = await self.db.scalar(
            select(AuthActionToken)
            .where(
                AuthActionToken.token_hash == token_digest,
                AuthActionToken.action_type == "email_verify",
            )
        )
        if not action or action.used_at is not None or action.expires_at <= now:
            raise BadRequestError("Посилання підтвердження недійсне або прострочене")

        user = await self.db.get(User, action.user_id)
        if not user or not user.is_active:
            raise NotFoundError("Користувача не знайдено")

        action.used_at = now
        user.is_email_verified = True
        await self.db.commit()

    async def _issue_session_tokens(self, user: User) -> tuple[AuthTokenResponse, str]:
        raw_refresh = generate_opaque_token(48)
        refresh_row = RefreshToken(
            user_id=user.id,
            token_hash=hash_token(raw_refresh),
            expires_at=datetime.now(timezone.utc) + timedelta(days=self.settings.REFRESH_TOKEN_EXPIRE_DAYS),
        )
        self.db.add(refresh_row)
        await self.db.commit()

        access_token = create_access_token(subject=str(user.id), role=user.role.code)
        resp = AuthTokenResponse(
            access_token=access_token,
            expires_in_seconds=self.settings.JWT_ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            user=to_user_public(user),
        )
        return resp, raw_refresh

    async def login(self, payload: LoginRequest) -> tuple[AuthTokenResponse, str]:
        identifier = payload.email.strip().lower()
        user = await self.db.scalar(
            select(User)
            .options(joinedload(User.role))
            .where(or_(func.lower(User.email) == identifier, func.lower(User.username) == identifier))
        )
        if not user or not verify_password(payload.password, user.password_hash):
            raise UnauthorizedError("Невірний логін/email або пароль")
        if not user.is_active or user.deleted_at is not None:
            raise ForbiddenError("Обліковий запис деактивовано")

        return await self._issue_session_tokens(user)

    async def login_with_google(self, credential: str) -> tuple[AuthTokenResponse, str]:
        expected_client_id = self.settings.GOOGLE_CLIENT_ID.strip()
        if not expected_client_id:
            raise BadRequestError(
                "Вхід через Google ще не активовано (додайте GOOGLE_CLIENT_ID у налаштуваннях сервера)"
            )

        async with httpx.AsyncClient(timeout=6.0) as client:
            resp = await client.get(
                "https://oauth2.googleapis.com/tokeninfo",
                params={"id_token": credential},
            )
        if resp.status_code != 200:
            raise UnauthorizedError("Недійсний або прострочений Google-токен")

        data = resp.json()
        if data.get("aud") != expected_client_id:
            raise UnauthorizedError("Google-токен видано для іншого застосунку")
        if data.get("iss") not in {"accounts.google.com", "https://accounts.google.com"}:
            raise UnauthorizedError("Недійсний видавець Google-токена")
        if str(data.get("email_verified", "")).lower() != "true":
            raise UnauthorizedError("Пошта Google не підтверджена")

        email_norm = str(data.get("email", "")).strip().lower()
        if not email_norm:
            raise UnauthorizedError("Google не повернув електронну пошту")

        picture = str(data.get("picture", "")).strip()
        safe_picture = picture if picture.startswith("https://") and len(picture) <= 500 else None

        user = await self.db.scalar(
            select(User).options(joinedload(User.role)).where(func.lower(User.email) == email_norm)
        )
        if user:
            if not user.is_active or user.deleted_at is not None:
                raise ForbiddenError("Обліковий запис деактивовано")
            user.is_email_verified = True
            if not user.avatar_url and safe_picture:
                user.avatar_url = safe_picture
        else:
            customer_role = await self.db.scalar(select(Role).where(Role.code == "customer"))
            if not customer_role:
                raise BadRequestError("Роль customer не налаштована в базі даних")

            base_name = re.sub(r"[^A-Za-z0-9_.-]", "", email_norm.split("@")[0])[:48]
            if len(base_name) < 3:
                base_name = "player"
            candidate = base_name
            for _ in range(5):
                taken = await self.db.scalar(
                    select(User.id).where(func.lower(User.username) == candidate.lower())
                )
                if not taken:
                    break
                candidate = f"{base_name[:40]}_{generate_opaque_token(3)}"

            user = User(
                role_id=customer_role.id,
                email=email_norm,
                username=candidate,
                password_hash=hash_password(generate_opaque_token(24)),
                avatar_url=safe_picture,
                is_email_verified=True,
                is_active=True,
            )
            self.db.add(user)
            await self.db.flush()
            user = await self.db.scalar(
                select(User).options(joinedload(User.role)).where(User.id == user.id)
            )
            assert user is not None

        return await self._issue_session_tokens(user)

    async def refresh(self, raw_refresh_token: str | None) -> tuple[AuthTokenResponse, str]:
        if not raw_refresh_token:
            raise UnauthorizedError("Refresh token відсутній")

        token_digest = hash_token(raw_refresh_token)
        now = datetime.now(timezone.utc)
        token_row = await self.db.scalar(
            select(RefreshToken).where(RefreshToken.token_hash == token_digest)
        )
        if not token_row:
            raise UnauthorizedError("Недійсний refresh token")

        if token_row.revoked_at is not None:
            await self.db.execute(
                update(RefreshToken)
                .where(RefreshToken.user_id == token_row.user_id, RefreshToken.revoked_at.is_(None))
                .values(revoked_at=now)
            )
            await self.db.commit()
            raise UnauthorizedError("Сесію відкликано через повторне використання токена")

        if token_row.expires_at <= now:
            token_row.revoked_at = now
            await self.db.commit()
            raise UnauthorizedError("Термін дії сесії вичерпано")

        user = await self.db.scalar(
            select(User).options(joinedload(User.role)).where(User.id == token_row.user_id)
        )
        if not user or not user.is_active or user.deleted_at is not None:
            raise ForbiddenError("Обліковий запис деактивовано")

        new_raw_refresh = generate_opaque_token(48)
        new_row = RefreshToken(
            user_id=user.id,
            token_hash=hash_token(new_raw_refresh),
            expires_at=now + timedelta(days=self.settings.REFRESH_TOKEN_EXPIRE_DAYS),
        )
        self.db.add(new_row)
        await self.db.flush()

        token_row.revoked_at = now
        token_row.replaced_by_id = new_row.id
        await self.db.commit()

        access_token = create_access_token(subject=str(user.id), role=user.role.code)
        resp = AuthTokenResponse(
            access_token=access_token,
            expires_in_seconds=self.settings.JWT_ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            user=to_user_public(user),
        )
        return resp, new_raw_refresh

    async def logout(self, raw_refresh_token: str | None) -> None:
        if not raw_refresh_token:
            return
        token_digest = hash_token(raw_refresh_token)
        token_row = await self.db.scalar(
            select(RefreshToken).where(RefreshToken.token_hash == token_digest)
        )
        if token_row and token_row.revoked_at is None:
            token_row.revoked_at = datetime.now(timezone.utc)
            await self.db.commit()

    async def forgot_password(self, email: str) -> str | None:
        email_norm = email.strip().lower()
        user = await self.db.scalar(
            select(User).where(User.email == email_norm, User.is_active.is_(True), User.deleted_at.is_(None))
        )
        if not user:
            return None

        raw_token = generate_opaque_token()
        action = AuthActionToken(
            user_id=user.id,
            action_type="password_reset",
            token_hash=hash_token(raw_token),
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=30),
        )
        self.db.add(action)
        await self.db.commit()

        reset_link = f"{self.settings.FRONTEND_URL}/reset-password?token={raw_token}"
        email_service.send(
            to_email=user.email,
            subject="GameTrade: скидання пароля",
            body=(
                f"Запит на скидання пароля для акаунта {user.username}.\n\n"
                f"Перейдіть за посиланням:\n{reset_link}\n\n"
                f"Посилання дійсне 30 хвилин."
            ),
        )
        return raw_token

    async def reset_password(self, payload: ResetPasswordRequest) -> None:
        now = datetime.now(timezone.utc)
        token_digest = hash_token(payload.token)
        action = await self.db.scalar(
            select(AuthActionToken).where(
                AuthActionToken.token_hash == token_digest,
                AuthActionToken.action_type == "password_reset",
            )
        )
        if not action or action.used_at is not None or action.expires_at <= now:
            raise BadRequestError("Токен відновлення недійсний або прострочений")

        user = await self.db.get(User, action.user_id)
        if not user or not user.is_active:
            raise NotFoundError("Користувача не знайдено")

        user.password_hash = hash_password(payload.new_password)
        action.used_at = now
        await self.db.execute(
            update(RefreshToken)
            .where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
            .values(revoked_at=now)
        )
        await self.db.commit()

    async def export_personal_data(self, user: User) -> dict:
        orders_rows = (
            await self.db.execute(
                select(Order).where(Order.customer_id == user.id).order_by(Order.created_at.desc())
            )
        ).scalars().all()
        messages_rows = (
            await self.db.execute(
                select(Message).where(Message.sender_id == user.id).order_by(Message.created_at.desc())
            )
        ).scalars().all()
        reviews_rows = (
            await self.db.execute(
                select(Review).where(Review.customer_id == user.id).order_by(Review.created_at.desc())
            )
        ).scalars().all()
        notifications_rows = (
            await self.db.execute(
                select(Notification).where(Notification.user_id == user.id).order_by(Notification.created_at.desc())
            )
        ).scalars().all()

        return {
            "exported_at": datetime.now(timezone.utc).isoformat(),
            "profile": {
                "id": str(user.id),
                "email": user.email,
                "username": user.username,
                "role": user.role.code,
                "is_email_verified": user.is_email_verified,
                "created_at": user.created_at.isoformat(),
            },
            "orders": [
                {
                    "id": str(o.id),
                    "order_number": o.order_number,
                    "status": o.status,
                    "total_price_cents": o.total_price_cents,
                    "currency": o.currency,
                    "created_at": o.created_at.isoformat(),
                }
                for o in orders_rows
            ],
            "messages": [
                {
                    "id": str(m.id),
                    "order_id": str(m.order_id),
                    "body": m.body,
                    "created_at": m.created_at.isoformat(),
                }
                for m in messages_rows
            ],
            "reviews": [
                {
                    "id": str(r.id),
                    "order_id": str(r.order_id),
                    "rating": r.rating,
                    "comment": r.comment,
                    "created_at": r.created_at.isoformat(),
                }
                for r in reviews_rows
            ],
            "notifications": [
                {
                    "id": str(n.id),
                    "title": n.title,
                    "body": n.body,
                    "created_at": n.created_at.isoformat(),
                }
                for n in notifications_rows
            ],
        }

    async def delete_own_account(self, user: User) -> None:
        if user.role.code == "administrator":
            active_admins = (
                await self.db.execute(
                    select(User.id)
                    .join(Role)
                    .where(
                        Role.code == "administrator",
                        User.is_active.is_(True),
                        User.deleted_at.is_(None),
                    )
                )
            ).scalars().all()
            if len(active_admins) <= 1:
                raise ConflictError("Неможливо видалити єдиного активного адміністратора")

        now = datetime.now(timezone.utc)
        short_id = str(user.id).split("-")[0]
        user.email = f"deleted_{user.id}@anonymized.gametrade-demo.com"
        user.username = f"deleted_{short_id}_{uuid.uuid4().hex[:6]}"
        user.password_hash = hash_password(generate_opaque_token(24))
        user.is_active = False
        user.is_email_verified = False
        user.deleted_at = now

        await self.db.execute(
            update(RefreshToken)
            .where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
            .values(revoked_at=now)
        )
        await self.db.commit()
