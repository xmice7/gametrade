import uuid

from sqlalchemy import or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.core.exceptions import ForbiddenError, NotFoundError
from app.models.communication import Message, Notification
from app.models.order import Order
from app.models.user import User
from app.schemas.communication import MessageOut, NotificationOut, SendMessageRequest
from app.services.auth_service import compute_user_badge
from app.services.sse_bus import sse_bus

class MessageService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def _assert_access(self, order_id: uuid.UUID, user: User) -> Order:
        order = await self.db.get(Order, order_id)
        if not order:
            raise NotFoundError("Замовлення не знайдено")
        role = user.role.code
        if role == "administrator" or order.customer_id == user.id or order.booster_id == user.id:
            return order
        raise ForbiddenError("Немає доступу до повідомлень цього замовлення")

    async def list_messages(self, order_id: uuid.UUID, user: User) -> list[MessageOut]:
        await self._assert_access(order_id, user)
        rows = (
            await self.db.execute(
                select(Message)
                .options(joinedload(Message.sender).joinedload(User.role))
                .where(Message.order_id == order_id)
                .order_by(Message.created_at.asc())
            )
        ).scalars().all()
        return [
            MessageOut(
                id=m.id,
                order_id=m.order_id,
                sender_id=m.sender_id,
                sender_username=m.sender.username,
                sender_role=m.sender.role.code,
                sender_badge=compute_user_badge(m.sender.email),
                body=m.body,
                is_system=m.is_system,
                created_at=m.created_at,
            )
            for m in rows
        ]

    async def send_message(
        self, order_id: uuid.UUID, user: User, payload: SendMessageRequest
    ) -> MessageOut:
        await self._assert_access(order_id, user)
        msg = Message(
            order_id=order_id,
            sender_id=user.id,
            body=payload.body.strip(),
            is_system=False,
        )
        self.db.add(msg)
        await self.db.commit()
        await self.db.refresh(msg)

        out = MessageOut(
            id=msg.id,
            order_id=msg.order_id,
            sender_id=msg.sender_id,
            sender_username=user.username,
            sender_role=user.role.code,
            sender_badge=compute_user_badge(user.email),
            body=msg.body,
            is_system=msg.is_system,
            created_at=msg.created_at,
        )
        await sse_bus.publish(order_id, "message", out.model_dump(mode="json"))
        return out

    async def list_user_threads(self, user: User) -> list[dict]:
        stmt = select(Order).options(
            joinedload(Order.snapshot),
            joinedload(Order.service),
            joinedload(Order.customer),
            joinedload(Order.booster),
            joinedload(Order.review),
        )
        if user.role.code != "administrator":
            stmt = stmt.where(or_(Order.customer_id == user.id, Order.booster_id == user.id))
        orders = (await self.db.execute(stmt.order_by(Order.updated_at.desc()).limit(50))).scalars().all()
        if not orders:
            return []

        order_ids = [o.id for o in orders]
        msg_rows = (
            await self.db.execute(
                select(Message)
                .where(Message.order_id.in_(order_ids))
                .order_by(Message.order_id, Message.created_at.desc())
            )
        ).scalars().all()

        latest_by_order: dict[uuid.UUID, Message] = {}
        for m in msg_rows:
            if m.order_id not in latest_by_order:
                latest_by_order[m.order_id] = m

        threads = []
        for o in orders:
            last_msg = latest_by_order.get(o.id)
            is_buyer = o.customer_id == user.id
            counterparty = (
                (o.booster.username if o.booster else None)
                if is_buyer
                else (o.customer.username if o.customer else None)
            )
            threads.append(
                {
                    "order_id": str(o.id),
                    "order_number": o.order_number,
                    "service_title": o.snapshot.service_title if o.snapshot else (o.service.title if o.service else ""),
                    "status": o.status,
                    "last_message": last_msg.body if last_msg else None,
                    "last_message_at": last_msg.created_at.isoformat() if last_msg else o.created_at.isoformat(),
                    "counterparty_username": counterparty,
                    "total_price_cents": o.total_price_cents,
                    "is_buyer": is_buyer,
                    "has_review": o.review is not None,
                }
            )
        return threads

    async def list_notifications(self, user: User) -> list[NotificationOut]:
        rows = (
            await self.db.execute(
                select(Notification)
                .where(Notification.user_id == user.id)
                .order_by(Notification.created_at.desc())
                .limit(50)
            )
        ).scalars().all()
        return [NotificationOut.model_validate(n) for n in rows]

    async def mark_notification_read(self, notification_id: uuid.UUID, user: User) -> NotificationOut:
        notif = await self.db.get(Notification, notification_id)
        if not notif or notif.user_id != user.id:
            raise NotFoundError("Сповіщення не знайдено")
        notif.is_read = True
        await self.db.commit()
        return NotificationOut.model_validate(notif)

    async def mark_all_notifications_read(self, user: User) -> None:
        await self.db.execute(
            update(Notification)
            .where(Notification.user_id == user.id, Notification.is_read.is_(False))
            .values(is_read=True)
        )
        await self.db.commit()
