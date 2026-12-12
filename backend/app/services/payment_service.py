import json
import uuid
from datetime import datetime, timezone
from typing import Any, Mapping

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import flag_modified

from app.core.config import get_settings
from app.core.exceptions import BadRequestError, ConflictError, ForbiddenError, NotFoundError
from app.models.audit import AuditLog
from app.models.catalog import Game, Service
from app.models.communication import Message
from app.models.order import Order, OrderStatusHistory
from app.models.payment import Payment, PaymentEvent, Refund
from app.models.user import User
from app.providers.base import PaymentProvider, WebhookEventResult
from app.providers.manual_provider import ManualPaymentProvider
from app.providers.stripe_provider import StripePaymentProvider, sign_stripe_payload
from app.schemas.payment import CheckoutRequest, CheckoutResponse, PaymentOut, RefundOut
from app.services.order_service import (
    compute_booster_earnings_cents,
    create_notification,
    validate_transition,
)
from app.services.sse_bus import sse_bus

PROVIDER_REGISTRY: dict[str, type[PaymentProvider]] = {
    "stripe": StripePaymentProvider,
    "manual": ManualPaymentProvider,
}

def get_payment_provider(name: str) -> PaymentProvider:
    cls = PROVIDER_REGISTRY.get(name)
    if not cls:
        raise BadRequestError(f"Непідтримуваний платіжний провайдер: '{name}'")
    return cls()

class PaymentService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.settings = get_settings()

    async def create_checkout(self, customer: User, payload: CheckoutRequest) -> CheckoutResponse:
        order = await self.db.get(Order, payload.order_id)
        if not order:
            raise NotFoundError("Замовлення не знайдено")
        if order.customer_id != customer.id:
            raise ForbiddenError("Неможливо оплатити чуже замовлення")
        if order.status != "awaiting_payment":
            raise ConflictError(f"Замовлення у статусі '{order.status}' не очікує оплати")
        if order.expires_at <= datetime.now(timezone.utc):
            raise ConflictError("Час на оплату замовлення вичерпано")
        if order.total_price_cents <= 0:
            raise ConflictError("Сума замовлення повинна бути більшою за 0")

        provider = get_payment_provider(payload.provider)
        payment = Payment(
            order_id=order.id,
            provider=provider.provider_name,
            amount_cents=order.total_price_cents,
            currency=order.currency,
            status="pending",
        )
        self.db.add(payment)
        await self.db.flush()

        success_url = f"{self.settings.effective_frontend_url}/payment/result?order_id={order.id}"
        cancel_url = f"{self.settings.effective_frontend_url}/payment/result?order_id={order.id}&cancelled=1"

        res = await provider.create_payment(order, payment, success_url, cancel_url)
        payment.provider_session_id = res.provider_session_id
        payment.provider_payment_intent_id = res.provider_payment_intent_id
        payment.checkout_url = res.checkout_url
        payment.status = res.initial_status
        await self.db.commit()
        await self.db.refresh(payment)

        return CheckoutResponse(
            payment_id=payment.id,
            order_id=order.id,
            provider=payment.provider,
            status=payment.status,
            amount_cents=payment.amount_cents,
            currency=payment.currency,
            checkout_url=payment.checkout_url,
            provider_session_id=payment.provider_session_id,
            instructions=res.instructions,
        )

    async def list_order_payments(self, order_id: uuid.UUID, user: User) -> list[PaymentOut]:
        order = await self.db.get(Order, order_id)
        if not order:
            raise NotFoundError("Замовлення не знайдено")
        if user.role.code != "administrator" and order.customer_id != user.id:
            raise ForbiddenError("Немає доступу до платежів цього замовлення")
        rows = (
            await self.db.execute(
                select(Payment).where(Payment.order_id == order_id).order_by(Payment.created_at.desc())
            )
        ).scalars().all()
        return [PaymentOut.model_validate(p) for p in rows]

    async def _fulfill_p2p_after_payment(self, order: Order) -> None:
        service = await self.db.get(Service, order.service_id)
        customer = await self.db.get(User, order.customer_id)
        game = await self.db.get(Game, service.game_id) if service else None

        buyer_name = customer.username if customer else "Покупець"
        game_label = f"{game.name}, " if game else ""
        title = service.title if service else order.order_number
        will_auto_deliver = bool(
            service
            and service.seller_id
            and service.auto_delivery
            and len(list(service.delivery_items_json or [])) > 0
        )

        if will_auto_deliver:
            paid_chat_body = (
                f"Покупець {buyer_name} оплатив замовлення #{order.order_number}. "
                f"{game_label}{title}. Товар видано автоматично.\n"
                f"{buyer_name}, перевірте товар і натисніть кнопку «Підтвердити виконання замовлення»."
            )
        else:
            paid_chat_body = (
                f"Покупець {buyer_name} оплатив замовлення #{order.order_number}. "
                f"{game_label}{title}.\n"
                f"{buyer_name}, не забудьте потім натиснути кнопку «Підтвердити виконання замовлення»."
            )

        self.db.add(
            Message(
                order_id=order.id,
                sender_id=order.customer_id,
                body=paid_chat_body,
                is_system=True,
            )
        )

        if not service or not service.seller_id:
            return

        order.booster_id = service.seller_id
        order.status = "assigned"
        self.db.add(
            OrderStatusHistory(
                order_id=order.id,
                from_status="paid",
                to_status="assigned",
                changed_by_user_id=None,
                comment="Замовлення передано продавцю лоту",
            )
        )

        if service.post_payment_message:
            self.db.add(
                Message(
                    order_id=order.id,
                    sender_id=service.seller_id,
                    body=service.post_payment_message,
                    is_system=False,
                )
            )

        items = list(service.delivery_items_json or [])
        if service.auto_delivery and len(items) > 0:
            delivered_item = items.pop(0)
            service.delivery_items_json = items
            service.stock_quantity = len(items)
            flag_modified(service, "delivery_items_json")

            self.db.add(
                Message(
                    order_id=order.id,
                    sender_id=service.seller_id,
                    body=f"[Автоматична видача товару]\n{delivered_item}",
                    is_system=True,
                )
            )
            order.status = "in_progress"
            order.progress_percent = 100
            self.db.add(
                OrderStatusHistory(
                    order_id=order.id,
                    from_status="assigned",
                    to_status="in_progress",
                    changed_by_user_id=None,
                    comment="Товар видано автоматично — очікується підтвердження покупця",
                )
            )
            await create_notification(
                self.db,
                user_id=order.customer_id,
                order_id=order.id,
                event_type="order_delivered",
                title="Товар автоматично видано",
                body=f"Товар до {order.order_number} видано в чат. Перевірте його та підтвердіть виконання.",
            )
            await create_notification(
                self.db,
                user_id=service.seller_id,
                order_id=order.id,
                event_type="new_sale",
                title="Товар видано, очікується підтвердження",
                body=f"Покупець оплатив {order.order_number}, товар видано зі складу. Кошти в гаранті до підтвердження.",
            )
        else:
            if service.stock_quantity is not None and service.stock_quantity > 0:
                service.stock_quantity -= 1
            await create_notification(
                self.db,
                user_id=service.seller_id,
                order_id=order.id,
                event_type="new_sale",
                title="Нове оплачене замовлення",
                body=f"Покупець оплатив {order.order_number}. Перейдіть у чат замовлення для виконання.",
            )

    async def handle_provider_webhook(
        self, provider_name: str, raw_body: bytes, headers: Mapping[str, str]
    ) -> dict[str, Any]:
        provider = get_payment_provider(provider_name)
        event = await provider.handle_webhook(raw_body, headers)
        return await self._process_webhook_event(event)

    async def _process_webhook_event(self, event: WebhookEventResult) -> dict[str, Any]:
        existing_evt = await self.db.scalar(
            select(PaymentEvent).where(
                PaymentEvent.provider == event.provider,
                PaymentEvent.provider_event_id == event.provider_event_id,
            )
        )
        if existing_evt:
            return {"status": "ignored_duplicate", "event_id": event.provider_event_id}

        payment: Payment | None = None
        if event.payment_id:
            try:
                pid = uuid.UUID(event.payment_id)
                payment = await self.db.scalar(
                    select(Payment).where(Payment.id == pid).with_for_update()
                )
            except ValueError:
                payment = None

        if payment is None and event.session_id:
            payment = await self.db.scalar(
                select(Payment)
                .where(
                    Payment.provider == event.provider,
                    Payment.provider_session_id == event.session_id,
                )
                .with_for_update()
            )

        if payment is None:
            self.db.add(
                PaymentEvent(
                    payment_id=None,
                    provider=event.provider,
                    provider_event_id=event.provider_event_id,
                    event_type=event.event_type,
                    payload_json=event.raw_payload,
                    processing_status="failed",
                )
            )
            await self.db.commit()
            return {"status": "payment_not_found", "event_id": event.provider_event_id}

        order = await self.db.scalar(
            select(Order).where(Order.id == payment.order_id).with_for_update()
        )
        assert order is not None

        if event.outcome == "ignored":
            self.db.add(
                PaymentEvent(
                    payment_id=payment.id,
                    provider=event.provider,
                    provider_event_id=event.provider_event_id,
                    event_type=event.event_type,
                    payload_json=event.raw_payload,
                    processing_status="processed",
                )
            )
            await self.db.commit()
            return {"status": "ignored", "event_id": event.provider_event_id}

        if event.outcome in {"failed", "expired", "cancelled"}:
            if payment.status == "pending":
                payment.status = event.outcome
                payment.failure_reason = event.failure_reason
            self.db.add(
                PaymentEvent(
                    payment_id=payment.id,
                    provider=event.provider,
                    provider_event_id=event.provider_event_id,
                    event_type=event.event_type,
                    payload_json=event.raw_payload,
                    processing_status="processed",
                )
            )
            await self.db.commit()
            await sse_bus.publish(
                order.id,
                "payment_updated",
                {"payment_status": payment.status, "order_status": order.status},
            )
            return {"status": payment.status, "event_id": event.provider_event_id}

        amount_matches = event.amount_cents is not None and event.amount_cents == payment.amount_cents
        currency_matches = event.currency is not None and event.currency.upper() == payment.currency.upper()

        if not (amount_matches and currency_matches):
            payment.status = "amount_mismatch"
            payment.failure_reason = (
                f"Невідповідність суми/валюти: очікувалось {payment.amount_cents} {payment.currency}, "
                f"отримано {event.amount_cents} {event.currency}"
            )
            self.db.add(
                PaymentEvent(
                    payment_id=payment.id,
                    provider=event.provider,
                    provider_event_id=event.provider_event_id,
                    event_type=event.event_type,
                    payload_json=event.raw_payload,
                    processing_status="amount_mismatch",
                )
            )
            self.db.add(
                AuditLog(
                    actor_user_id=None,
                    action="payment_amount_mismatch",
                    entity_type="payment",
                    entity_id=str(payment.id),
                    old_values_json={"expected_cents": payment.amount_cents, "currency": payment.currency},
                    new_values_json={"received_cents": event.amount_cents, "currency": event.currency},
                )
            )
            await self.db.commit()
            return {"status": "amount_mismatch", "event_id": event.provider_event_id}

        if event.payment_intent_id:
            payment.provider_payment_intent_id = event.payment_intent_id
        payment.status = "succeeded"
        payment.failure_reason = None

        if order.status == "awaiting_payment":
            order.status = "paid"
            order.paid_at = datetime.now(timezone.utc)
            self.db.add(
                OrderStatusHistory(
                    order_id=order.id,
                    from_status="awaiting_payment",
                    to_status="paid",
                    changed_by_user_id=None,
                    comment=f"Оплату підтверджено webhook ({event.provider})",
                )
            )
            await create_notification(
                self.db,
                user_id=order.customer_id,
                order_id=order.id,
                event_type="order_paid",
                title="Оплату підтверджено",
                body=f"Оплата замовлення {order.order_number} на суму ${order.total_price_cents / 100:.2f} успішна.",
            )
            await self._fulfill_p2p_after_payment(order)

        self.db.add(
            PaymentEvent(
                payment_id=payment.id,
                provider=event.provider,
                provider_event_id=event.provider_event_id,
                event_type=event.event_type,
                payload_json=event.raw_payload,
                processing_status="processed",
            )
        )
        try:
            await self.db.commit()
        except IntegrityError:
            await self.db.rollback()
            return {"status": "ignored_duplicate", "event_id": event.provider_event_id}

        await sse_bus.publish(
            order.id,
            "payment_updated",
            {"payment_status": payment.status, "order_status": order.status},
        )
        return {"status": "processed", "event_id": event.provider_event_id, "order_status": order.status}

    async def get_sandbox_session_info(self, session_id: str) -> dict[str, Any]:
        if not self.settings.is_local_stripe_sandbox:
            raise NotFoundError("Локальний sandbox вимкнено")
        payment = await self.db.scalar(
            select(Payment).where(Payment.provider == "stripe", Payment.provider_session_id == session_id)
        )
        if not payment:
            raise NotFoundError("Платіжну сесію не знайдено")
        order = await self.db.get(Order, payment.order_id)
        return {
            "session_id": session_id,
            "payment_id": str(payment.id),
            "order_id": str(payment.order_id),
            "order_number": order.order_number if order else None,
            "amount_cents": payment.amount_cents,
            "currency": payment.currency,
            "payment_status": payment.status,
            "order_status": order.status if order else None,
        }

    async def simulate_sandbox_webhook(
        self, session_id: str, action: str, override_amount_cents: int | None = None
    ) -> dict[str, Any]:
        if not self.settings.is_local_stripe_sandbox:
            raise NotFoundError("Локальний sandbox вимкнено")
        payment = await self.db.scalar(
            select(Payment).where(Payment.provider == "stripe", Payment.provider_session_id == session_id)
        )
        if not payment:
            raise NotFoundError("Платіжну сесію не знайдено")

        if action == "duplicate":
            last_evt = await self.db.scalar(
                select(PaymentEvent)
                .where(PaymentEvent.payment_id == payment.id)
                .order_by(PaymentEvent.processed_at.desc())
            )
            if not last_evt:
                raise BadRequestError("Для цієї сесії ще не було події для дублювання")
            raw_body = json.dumps(last_evt.payload_json).encode("utf-8")
            sig = sign_stripe_payload(raw_body, self.settings.STRIPE_WEBHOOK_SECRET)
            return await self.handle_provider_webhook("stripe", raw_body, {"Stripe-Signature": sig})

        event_type_map = {
            "succeed": "checkout.session.completed",
            "mismatch": "checkout.session.completed",
            "decline": "payment_intent.payment_failed",
            "expire": "checkout.session.expired",
        }
        amount = (
            override_amount_cents
            if (action == "mismatch" and override_amount_cents is not None)
            else (payment.amount_cents - 100 if action == "mismatch" else payment.amount_cents)
        )
        payload = {
            "id": f"evt_test_{uuid.uuid4().hex[:20]}",
            "type": event_type_map[action],
            "data": {
                "object": {
                    "id": session_id,
                    "payment_intent": payment.provider_payment_intent_id,
                    "amount_total": max(1, amount),
                    "currency": payment.currency.lower(),
                    "metadata": {
                        "order_id": str(payment.order_id),
                        "payment_id": str(payment.id),
                    },
                    "last_payment_error": (
                        {"message": "Тестова картка відхилена (insufficient_funds)"}
                        if action == "decline"
                        else None
                    ),
                }
            },
        }
        raw_body = json.dumps(payload).encode("utf-8")
        sig = sign_stripe_payload(raw_body, self.settings.STRIPE_WEBHOOK_SECRET)
        return await self.handle_provider_webhook("stripe", raw_body, {"Stripe-Signature": sig})

    async def admin_confirm_manual_payment(
        self, payment_id: uuid.UUID, admin: User, comment: str | None = None
    ) -> PaymentOut:
        payment = await self.db.scalar(
            select(Payment).where(Payment.id == payment_id).with_for_update()
        )
        if not payment:
            raise NotFoundError("Платіж не знайдено")
        if payment.provider != "manual":
            raise ConflictError("Ручне підтвердження доступне лише для manual-платежів")
        if payment.status == "succeeded":
            return PaymentOut.model_validate(payment)
        if payment.status != "pending_manual":
            raise ConflictError(f"Неможливо підтвердити платіж у статусі '{payment.status}'")

        order = await self.db.scalar(
            select(Order).where(Order.id == payment.order_id).with_for_update()
        )
        assert order is not None
        validate_transition(order.status, "paid")

        payment.status = "succeeded"
        order.status = "paid"
        order.paid_at = datetime.now(timezone.utc)

        self.db.add(
            OrderStatusHistory(
                order_id=order.id,
                from_status="awaiting_payment",
                to_status="paid",
                changed_by_user_id=admin.id,
                comment=comment or "Ручне підтвердження оплати адміністратором",
            )
        )
        self.db.add(
            AuditLog(
                actor_user_id=admin.id,
                action="manual_payment_confirmed",
                entity_type="payment",
                entity_id=str(payment.id),
                old_values_json={"payment_status": "pending_manual", "order_status": "awaiting_payment"},
                new_values_json={"payment_status": "succeeded", "order_status": "paid", "amount_cents": payment.amount_cents},
            )
        )
        await create_notification(
            self.db,
            user_id=order.customer_id,
            order_id=order.id,
            event_type="order_paid",
            title="Оплату підтверджено",
            body=f"Адміністратор підтвердив оплату замовлення {order.order_number}.",
        )
        await self._fulfill_p2p_after_payment(order)
        await self.db.commit()
        await self.db.refresh(payment)
        return PaymentOut.model_validate(payment)

    async def admin_refund_payment(
        self,
        payment_id: uuid.UUID,
        admin: User,
        amount_cents: int | None,
        reason: str,
    ) -> RefundOut:
        payment = await self.db.scalar(
            select(Payment).where(Payment.id == payment_id).with_for_update()
        )
        if not payment:
            raise NotFoundError("Платіж не знайдено")
        if payment.status not in {"succeeded", "partially_refunded"}:
            raise ConflictError(f"Повернення неможливе для платежу у статусі '{payment.status}'")

        already_refunded = int(
            (
                await self.db.scalar(
                    select(func.coalesce(func.sum(Refund.amount_cents), 0)).where(
                        Refund.payment_id == payment.id,
                        Refund.status == "succeeded",
                    )
                )
            )
            or 0
        )
        remaining = payment.amount_cents - already_refunded
        refund_amount = remaining if amount_cents is None else amount_cents
        if refund_amount <= 0 or refund_amount > remaining:
            raise ConflictError(f"Сума повернення має бути в межах 1..{remaining} центів")

        order = await self.db.scalar(
            select(Order).where(Order.id == payment.order_id).with_for_update()
        )
        assert order is not None
        if not (order.status == "refunded" and payment.status == "partially_refunded"):
            validate_transition(order.status, "refunded")

        provider = get_payment_provider(payment.provider)
        prov_res = await provider.refund_payment(payment, refund_amount, reason)

        refund = Refund(
            payment_id=payment.id,
            order_id=order.id,
            initiated_by_user_id=admin.id,
            provider_refund_id=prov_res.provider_refund_id,
            amount_cents=refund_amount,
            currency=payment.currency,
            reason=reason,
            status=prov_res.status,
        )
        self.db.add(refund)

        if prov_res.status == "succeeded":
            new_total_refunded = already_refunded + refund_amount
            old_pay_status = payment.status
            old_order_status = order.status
            payment.status = "refunded" if new_total_refunded == payment.amount_cents else "partially_refunded"
            order.status = "refunded"
            order.booster_earnings_cents = 0
            order.credentials_encrypted = None

            self.db.add(
                OrderStatusHistory(
                    order_id=order.id,
                    from_status=old_order_status,
                    to_status="refunded",
                    changed_by_user_id=admin.id,
                    comment=f"Повернення ${refund_amount / 100:.2f}: {reason}",
                )
            )
            self.db.add(
                AuditLog(
                    actor_user_id=admin.id,
                    action="payment_refunded",
                    entity_type="payment",
                    entity_id=str(payment.id),
                    old_values_json={"payment_status": old_pay_status, "order_status": old_order_status},
                    new_values_json={
                        "payment_status": payment.status,
                        "order_status": "refunded",
                        "refund_amount_cents": refund_amount,
                        "reason": reason,
                    },
                )
            )
            await create_notification(
                self.db,
                user_id=order.customer_id,
                order_id=order.id,
                event_type="order_refunded",
                title="Кошти повернуто",
                body=f"За замовленням {order.order_number} оформлено повернення на суму ${refund_amount / 100:.2f}.",
            )

        await self.db.commit()
        await self.db.refresh(refund)
        await sse_bus.publish(
            order.id,
            "status_changed",
            {"status": order.status, "payment_status": payment.status},
        )
        return RefundOut.model_validate(refund)
