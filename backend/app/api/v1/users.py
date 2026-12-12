from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import clear_refresh_cookie, get_current_user
from app.core.database import get_db
from app.core.exceptions import ConflictError, ValidationDomainError
from app.models.user import User
from app.schemas.auth import MessageResponse, UpdateProfileRequest, UserPublic
from app.services.auth_service import AuthService, to_user_public

router = APIRouter(prefix="/users", tags=["Users & Privacy"])

@router.get("/me", response_model=UserPublic)
async def get_me(current_user: User = Depends(get_current_user)):
    return to_user_public(current_user)

@router.patch("/me", response_model=UserPublic)
async def update_me(
    payload: UpdateProfileRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    changed = False
    if payload.username is not None and payload.username != current_user.username:
        existing = await db.scalar(select(User).where(User.username == payload.username))
        if existing:
            raise ConflictError("Такий нікнейм уже зайнятий")
        current_user.username = payload.username
        changed = True

    if "avatar_url" in payload.model_fields_set:
        raw_avatar = (payload.avatar_url or "").strip()
        if not raw_avatar:
            current_user.avatar_url = None
        else:
            if not (
                raw_avatar.startswith("data:image/")
                or raw_avatar.startswith("http://")
                or raw_avatar.startswith("https://")
            ):
                raise ValidationDomainError("Некоректний формат аватара (очікується зображення)")
            current_user.avatar_url = raw_avatar
        changed = True

    if changed:
        await db.commit()
    return to_user_public(current_user)

@router.get("/me/export")
async def export_my_data(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = AuthService(db)
    return await svc.export_personal_data(current_user)

@router.delete("/me", response_model=MessageResponse)
async def delete_my_account(
    response: Response,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = AuthService(db)
    await svc.delete_own_account(current_user)
    clear_refresh_cookie(response)
    return MessageResponse(message="Персональні дані видалено, акаунт деактивовано")
