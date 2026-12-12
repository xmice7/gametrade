import uuid
import jwt
from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.api.deps import get_current_user, get_optional_user
from app.core.database import get_db
from app.core.exceptions import UnauthorizedError
from app.core.security import decode_access_token
from app.models.user import User
from app.schemas.auth import MessageResponse
from app.schemas.communication import MessageOut, NotificationOut, SendMessageRequest
from app.services.message_service import MessageService
from app.services.sse_bus import sse_bus

router = APIRouter(tags=["Messages & Notifications"])

@router.get("/messages/threads")
async def list_message_threads(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await MessageService(db).list_user_threads(current_user)

@router.get("/orders/{order_id}/messages", response_model=list[MessageOut])
async def list_order_messages(
    order_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await MessageService(db).list_messages(order_id, current_user)

@router.post("/orders/{order_id}/messages", response_model=MessageOut)
async def send_order_message(
    order_id: uuid.UUID,
    payload: SendMessageRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await MessageService(db).send_message(order_id, current_user, payload)

@router.get("/orders/{order_id}/stream")
async def stream_order_events(
    order_id: uuid.UUID,
    token: str | None = Query(default=None),
    header_user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    user = header_user
    if user is None and token:
        try:
            payload = decode_access_token(token)
            user_id = payload.get("sub")
            if user_id:
                user = await db.scalar(
                    select(User).options(joinedload(User.role)).where(User.id == user_id)
                )
        except jwt.PyJWTError as exc:
            raise UnauthorizedError("Недійсний токен для SSE") from exc

    if user is None or not user.is_active or user.deleted_at is not None:
        raise UnauthorizedError("Потрібна авторизація для підключення до стріму замовлення")

    await MessageService(db)._assert_access(order_id, user)
    return StreamingResponse(
        sse_bus.subscribe(order_id),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )

@router.get("/notifications", response_model=list[NotificationOut])
async def list_notifications(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await MessageService(db).list_notifications(current_user)

@router.patch("/notifications/{notification_id}/read", response_model=NotificationOut)
async def read_notification(
    notification_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await MessageService(db).mark_notification_read(notification_id, current_user)

@router.post("/notifications/read-all", response_model=MessageResponse)
async def read_all_notifications(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await MessageService(db).mark_all_notifications_read(current_user)
    return MessageResponse(message="Усі сповіщення позначено як прочитані")
