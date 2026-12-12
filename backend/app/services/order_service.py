import secrets
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from app.core.config import get_settings
from app.core.email import email_service
from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError, ValidationDomainError
from app.core.security import decrypt_credentials, encrypt_credentials
from app.models.communication import Message, Notification, Review
from app.models.order import Order, OrderConfigurationSnapshot, OrderStatusHistory
from app.models.user import User
from app.schemas.order import (
    BoosterProgressUpdateRequest,
    BoosterStatusUpdateRequest,
    CreateOrderRequest,
    OrderDetailOut,
    OrderSnapshotOut,
    OrderStatusHistoryOut,
    OrderSummaryOut,
)
from app.schemas.pricing import PriceCalculateRequest
from app.services.pricing_engine import PricingEngine
from app.services.sse_bus import sse_bus

CLOSED_STATUSES = {"completed", "cancelled", "refunded"}

ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "awaiting_payment": {"paid", "cancelled"},
    "paid": {"assigned", "refunded"},
    "assigned": {"in_progress", "refunded"},
    "in_progress": {"completed", "refunded"},
    "completed": {"refunded"},
    "cancelled": set(),
    "refunded": set(),
}

def validate_transition(from_status: str, to_status: str) -> None:
    allowed = ALLOWED_TRANSITIONS.get(from_status, set())
    if to_status not in allowed:
        raise ConflictError(
            f"Заборонений перехід статусу замовлення: '{from_status}' -> '{to_status}'"
        )

def compute_booster_earnings_cents(total_price_cents: int, commission_percent: int) -> int:
    val = Decimal(total_price_cents) * Decimal(commission_percent) / Decimal(100)
    return int(val.quantize(Decimal("1"), rounding=ROUND_HALF_UP))

def generate_order_number() -> str:
    now = datetime.now(timezone.utc)
    suffix = secrets.token_hex(3).upper()
    return f"GT-{now.year}-{now.strftime('%m%d')}-{suffix}"

async def create_notification(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    order_id: uuid.UUID | None,
    event_type: str,
    title: str,
    body: str,
    send_email: bool = True,
) -> Notification:
    notif = Notification(
        user_id=user_id,
        order_id=order_id,
        event_type=event_type,
        title=title,
        body=body,
    )
    db.add(notif)
    if send_email:
        user = await db.get(User, user_id)
        if user and user.email and not user.email.endswith("@anonymized.gametrade-demo.com"):
            email_service.send(to_email=user.email, subject=f"GameTrade: {title}", body=body)
    return notif

def _to_order_summary(order: Order) -> OrderSummaryOut:
    return OrderSummaryOut(
        id=order.id,
        order_number=order.order_number,
        service_id=order.service_id,
        service_slug=order.service.slug if order.service else None,
        service_title=order.snapshot.service_title if order.snapshot else (order.service.title if order.service else ""),
        customer_id=order.customer_id,
        customer_username=order.customer.username if order.customer else None,
        booster_id=order.booster_id,
        booster_username=order.booster.username if order.booster else None,
        status=order.status,
        total_price_cents=order.total_price_cents,
        booster_commission_percent=order.booster_commission_percent,
        booster_earnings_cents=order.booster_earnings_cents,
        currency=order.currency,
        progress_percent=order.progress_percent,
        expires_at=order.expires_at,
        paid_at=order.paid_at,
        completed_at=order.completed_at,
        created_at=order.created_at,
    )

class OrderService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.settings = get_settings()

    async def create_order(self, customer: User, payload: CreateOrderRequest) -> OrderDetailOut:
        pricing_req = PriceCalculateRequest(
            service_id=payload.service_id,
            service_slug=payload.service_slug,
            configuration=payload.configuration,
            promo_code=payload.promo_code,
        )
        pricing_engine = PricingEngine(self.db)
        service = await pricing_engine._load_service(pricing_req)
        computed = await pricing_engine.calculate_for_service(
            service, payload.configuration, payload.promo_code
        )
        breakdown = computed.breakdown

        if service.seller_id is not None and service.seller_id == customer.id:
            raise ValidationDomainError("Ви не можете придбати власну пропозицію")
        if service.stock_quantity is not None and service.stock_quantity <= 0:
            raise ValidationDomainError("Товар закінчився в наявності")

        encrypted_creds: str | None = None
        if service.requires_credentials:
            if payload.credentials is None:
                raise ValidationDomainError(
                    "Для цієї послуги потрібно вказати облікові дані тестового ігрового акаунта"
                )
            encrypted_creds = encrypt_credentials(payload.credentials.model_dump())
        elif payload.credentials is not None:
            encrypted_creds = encrypt_credentials(payload.credentials.model_dump())

        now = datetime.now(timezone.utc)
        expires_at = now + timedelta(minutes=self.settings.UNPAID_ORDER_EXPIRY_MINUTES)

        if computed.promo_code_obj is not None:
            computed.promo_code_obj.used_count += 1

        is_p2p_seller = service.seller_id is not None
        commission_pct = 95 if is_p2p_seller else self.settings.DEFAULT_BOOSTER_COMMISSION_PERCENT

        order = Order(
            order_number=generate_order_number(),
            customer_id=customer.id,
            booster_id=service.seller_id if is_p2p_seller else None,
            service_id=service.id,
            promo_code_id=computed.promo_code_obj.id if computed.promo_code_obj else None,
            status="awaiting_payment",
            total_price_cents=breakdown.total_price_cents,
            booster_commission_percent=commission_pct,
            booster_earnings_cents=0,
            currency=breakdown.currency,
            progress_percent=0,
            credentials_encrypted=encrypted_creds,
            customer_comment=payload.customer_comment,
            expires_at=expires_at,
        )
        self.db.add(order)
        await self.db.flush()

        snapshot = OrderConfigurationSnapshot(
            order_id=order.id,
            service_title=service.title,
            pricing_model=service.pricing_model,
            selected_options_json=breakdown.normalized_config,
            price_breakdown_json=breakdown.model_dump(mode="json"),
            base_price_cents=breakdown.base_price_cents,
            modifiers_total_cents=breakdown.quality_delta_cents + breakdown.modifiers_total_cents,
            discount_cents=breakdown.discount_cents + breakdown.promo_discount_cents,
            total_price_cents=breakdown.total_price_cents,
            estimated_hours=breakdown.estimated_hours,
        )
        self.db.add(snapshot)
        self.db.add(
            OrderStatusHistory(
                order_id=order.id,
                from_status=None,
                to_status="awaiting_payment",
                changed_by_user_id=customer.id,
                comment="Замовлення створено, очікується оплата",
            )
        )
        await self.db.commit()
        return await self.get_order_detail(order.id, customer)

    async def _load_order(self, order_id: uuid.UUID) -> Order:
        order = await self.db.scalar(
            select(Order)
            .options(
                joinedload(Order.service),
                joinedload(Order.customer),
                joinedload(Order.booster),
                joinedload(Order.snapshot),
                selectinload(Order.status_history).joinedload(OrderStatusHistory.changed_by),
                joinedload(Order.review),
            )
            .where(Order.id == order_id)
        )
        if not order:
            raise NotFoundError("Замовлення не знайдено")
        return order

    def _assert_order_access(self, order: Order, user: User) -> None:
        role = user.role.code
        if role == "administrator":
            return
        if order.customer_id == user.id or order.booster_id == user.id:
            return
        raise ForbiddenError("Немає доступу до цього замовлення")

    async def get_order_detail(self, order_id: uuid.UUID, user: User) -> OrderDetailOut:
        order = await self._load_order(order_id)
        self._assert_order_access(order, user)

        creds_dict = None
        if order.credentials_encrypted and order.status not in CLOSED_STATUSES:
            role = user.role.code
            can_read_creds = (
                role == "administrator"
                or order.customer_id == user.id
                or (order.booster_id == user.id and order.status in {"assigned", "in_progress"})
            )
            if can_read_creds:
                creds_dict = decrypt_credentials(order.credentials_encrypted)

        return OrderDetailOut(
            **_to_order_summary(order).model_dump(),
            customer_comment=order.customer_comment,
            credentials=creds_dict,
            has_credentials_stored=bool(order.credentials_encrypted),
            has_review=order.review is not None,
            snapshot=OrderSnapshotOut.model_validate(order.snapshot) if order.snapshot else None,
            status_history=[
                OrderStatusHistoryOut(
                    id=h.id,
                    from_status=h.from_status,
                    to_status=h.to_status,
                    changed_by_user_id=h.changed_by_user_id,
                    changed_by_username=h.changed_by.username if h.changed_by else "Система",
                    comment=h.comment,
                    created_at=h.created_at,
                )
                for h in order.status_history
            ],
        )

    async def list_customer_orders(self, customer: User) -> list[OrderSummaryOut]:
        rows = (
            await self.db.execute(
                select(Order)
                .options(joinedload(Order.service), joinedload(Order.snapshot), joinedload(Order.customer), joinedload(Order.booster))
                .where(Order.customer_id == customer.id)
                .order_by(Order.created_at.desc())
            )
        ).scalars().all()
        return [_to_order_summary(o) for o in rows]

    async def list_booster_orders(self, booster: User) -> list[OrderSummaryOut]:
        rows = (
            await self.db.execute(
                select(Order)
                .options(joinedload(Order.service), joinedload(Order.snapshot), joinedload(Order.customer), joinedload(Order.booster))
                .where(Order.booster_id == booster.id)
                .order_by(Order.created_at.desc())
            )
        ).scalars().all()
        return [_to_order_summary(o) for o in rows]

    async def cancel_order(self, order_id: uuid.UUID, user: User, reason: str | None = None) -> OrderDetailOut:
        order = await self._load_order(order_id)
        if user.role.code != "administrator" and order.customer_id != user.id:
            raise ForbiddenError("Ви не можете скасувати чуже замовлення")

        validate_transition(order.status, "cancelled")
        prev = order.status
        order.status = "cancelled"
        order.credentials_encrypted = None
        self.db.add(
            OrderStatusHistory(
                order_id=order.id,
                from_status=prev,
                to_status="cancelled",
                changed_by_user_id=user.id,
                comment=reason or "Скасовано клієнтом до оплати",
            )
        )
        await self.db.commit()
        await sse_bus.publish(order.id, "status_changed", {"status": "cancelled"})
        return await self.get_order_detail(order.id, user)

    async def booster_update_status(
        self, order_id: uuid.UUID, booster: User, payload: BoosterStatusUpdateRequest
    ) -> OrderDetailOut:
        order = await self._load_order(order_id)
        if order.booster_id != booster.id:
            raise ForbiddenError("Ви не призначені виконавцем цього замовлення")

        validate_transition(order.status, payload.status)
        prev = order.status
        order.status = payload.status

        if payload.status == "completed":
            order.completed_at = datetime.now(timezone.utc)
            order.progress_percent = 100
            order.booster_earnings_cents = compute_booster_earnings_cents(
                order.total_price_cents, order.booster_commission_percent
            )
            order.credentials_encrypted = None

            await create_notification(
                self.db,
                user_id=order.customer_id,
                order_id=order.id,
                event_type="order_completed",
                title="Замовлення виконано",
                body=f"Ваше замовлення {order.order_number} успішно завершено. Можете залишити відгук.",
            )

        self.db.add(
            OrderStatusHistory(
                order_id=order.id,
                from_status=prev,
                to_status=payload.status,
                changed_by_user_id=booster.id,
                comment=payload.comment or f"Виконавець перевів статус у {payload.status}",
            )
        )
        await self.db.commit()
        await sse_bus.publish(
            order.id,
            "status_changed",
            {"status": order.status, "progress_percent": order.progress_percent},
        )
        return await self.get_order_detail(order.id, booster)

    async def seller_mark_delivered(self, order_id: uuid.UUID, seller: User) -> OrderDetailOut:
        order = await self._load_order(order_id)
        if order.booster_id != seller.id:
            raise ForbiddenError("Ви не є продавцем цього замовлення")
        if order.status not in {"assigned", "in_progress"}:
            raise ConflictError("Це замовлення зараз не можна позначити виконаним")

        prev = order.status
        order.status = "in_progress"
        order.progress_percent = 100

        self.db.add(
            OrderStatusHistory(
                order_id=order.id,
                from_status=prev,
                to_status="in_progress",
                changed_by_user_id=seller.id,
                comment="Продавець підтвердив виконання — очікується підтвердження покупця",
            )
        )
        buyer_name = order.customer.username if order.customer else "Покупець"
        self.db.add(
            Message(
                order_id=order.id,
                sender_id=seller.id,
                body=(
                    f"Продавець {seller.username} позначив замовлення #{order.order_number} як виконане.\n"
                    f"{buyer_name}, перевірте результат і натисніть кнопку «Підтвердити виконання замовлення», "
                    f"щоб переказати кошти продавцю."
                ),
                is_system=True,
            )
        )
        await create_notification(
            self.db,
            user_id=order.customer_id,
            order_id=order.id,
            event_type="order_delivered",
            title="Продавець виконав замовлення",
            body=f"Перевірте замовлення #{order.order_number} та підтвердіть виконання для переказу коштів.",
        )

        await self.db.commit()
        await sse_bus.publish(
            order.id,
            "status_changed",
            {"status": order.status, "progress_percent": order.progress_percent},
        )
        return await self.get_order_detail(order.id, seller)

    async def confirm_order_completion(self, order_id: uuid.UUID, buyer: User) -> OrderDetailOut:
        order = await self._load_order(order_id)
        if order.customer_id != buyer.id:
            raise ForbiddenError("Підтвердити виконання може лише покупець замовлення")
        if order.status not in {"paid", "assigned", "in_progress"}:
            raise ConflictError("Це замовлення зараз не можна підтвердити")

        prev = order.status
        order.status = "completed"
        order.progress_percent = 100
        order.completed_at = datetime.now(timezone.utc)
        order.credentials_encrypted = None
        if order.booster_id:
            order.booster_earnings_cents = compute_booster_earnings_cents(
                order.total_price_cents, order.booster_commission_percent
            )

        self.db.add(
            OrderStatusHistory(
                order_id=order.id,
                from_status=prev,
                to_status="completed",
                changed_by_user_id=buyer.id,
                comment="Покупець підтвердив успішне виконання замовлення",
            )
        )
        seller_name = order.booster.username if order.booster else None
        confirm_body = (
            f"Покупець {buyer.username} підтвердив успішне виконання замовлення #{order.order_number} "
            f"і переказав кошти продавцю {seller_name}."
            if seller_name
            else f"Покупець {buyer.username} підтвердив успішне виконання замовлення #{order.order_number}."
        )
        self.db.add(
            Message(
                order_id=order.id,
                sender_id=buyer.id,
                body=confirm_body,
                is_system=True,
            )
        )
        if order.booster_id:
            await create_notification(
                self.db,
                user_id=order.booster_id,
                order_id=order.id,
                event_type="sale_completed",
                title="Замовлення підтверджено покупцем",
                body=f"Покупець {buyer.username} підтвердив виконання {order.order_number} — кошти зараховано.",
            )

        await self.db.commit()
        await sse_bus.publish(
            order.id,
            "status_changed",
            {"status": order.status, "progress_percent": order.progress_percent},
        )
        return await self.get_order_detail(order.id, buyer)

    async def booster_update_progress(
        self, order_id: uuid.UUID, booster: User, payload: BoosterProgressUpdateRequest
    ) -> OrderDetailOut:
        order = await self._load_order(order_id)
        if order.booster_id != booster.id:
            raise ForbiddenError("Ви не призначені виконавцем цього замовлення")
        if order.status != "in_progress":
            raise ConflictError("Прогрес можна оновлювати лише для замовлень у статусі 'in_progress'")

        order.progress_percent = payload.progress_percent
        if payload.comment:
            self.db.add(
                Message(
                    order_id=order.id,
                    sender_id=booster.id,
                    body=f"[Прогрес {payload.progress_percent}%] {payload.comment}",
                    is_system=False,
                )
            )
        await self.db.commit()
        await sse_bus.publish(
            order.id,
            "progress_updated",
            {"progress_percent": order.progress_percent, "comment": payload.comment},
        )
        return await self.get_order_detail(order.id, booster)

async def expire_unpaid_orders(db: AsyncSession) -> int:
    now = datetime.now(timezone.utc)
    rows = (
        await db.execute(
            select(Order)
            .where(Order.status == "awaiting_payment", Order.expires_at <= now)
            .with_for_update(skip_locked=True)
        )
    ).scalars().all()

    count = 0
    for order in rows:
        order.status = "cancelled"
        order.credentials_encrypted = None
        db.add(
            OrderStatusHistory(
                order_id=order.id,
                from_status="awaiting_payment",
                to_status="cancelled",
                changed_by_user_id=None,
                comment="Автоматичне скасування через 30 хв без оплати",
            )
        )
        count += 1

    if count > 0:
        await db.commit()
    return count
