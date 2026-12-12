import hashlib
import hmac
import json
import time
import uuid
from typing import Any, Mapping

import stripe

from app.core.config import get_settings
from app.core.exceptions import BadRequestError
from app.models.order import Order
from app.models.payment import Payment
from app.providers.base import (
    PaymentProvider,
    ProviderCheckoutResult,
    ProviderRefundResult,
    WebhookEventResult,
)

def sign_stripe_payload(raw_body: bytes, secret: str, timestamp: int | None = None) -> str:
    ts = int(time.time()) if timestamp is None else timestamp
    signed_payload = f"{ts}.".encode("utf-8") + raw_body
    sig = hmac.new(secret.encode("utf-8"), signed_payload, hashlib.sha256).hexdigest()
    return f"t={ts},v1={sig}"

def verify_stripe_signature(
    raw_body: bytes, sig_header: str, secret: str, tolerance_seconds: int = 300
) -> None:
    if not sig_header:
        raise BadRequestError("Відсутній заголовок підпису Stripe-Signature")

    parts: dict[str, list[str]] = {}
    for item in sig_header.split(","):
        if "=" not in item:
            continue
        k, v = item.strip().split("=", 1)
        parts.setdefault(k, []).append(v)

    timestamps = parts.get("t", [])
    signatures = parts.get("v1", [])
    if not timestamps or not signatures:
        raise BadRequestError("Некоректний формат заголовка Stripe-Signature")

    try:
        ts = int(timestamps[0])
    except ValueError as exc:
        raise BadRequestError("Некоректна мітка часу у Stripe-Signature") from exc

    if abs(int(time.time()) - ts) > tolerance_seconds:
        raise BadRequestError("Часова мітка webhook прострочена")

    expected = hmac.new(
        secret.encode("utf-8"),
        f"{ts}.".encode("utf-8") + raw_body,
        hashlib.sha256,
    ).hexdigest()

    if not any(hmac.compare_digest(expected, candidate) for candidate in signatures):
        raise BadRequestError("Недійсний криптографічний підпис webhook")

class StripePaymentProvider(PaymentProvider):
    provider_name = "stripe"

    def __init__(self) -> None:
        self.settings = get_settings()

    async def create_payment(
        self,
        order: Order,
        payment: Payment,
        success_url: str,
        cancel_url: str,
    ) -> ProviderCheckoutResult:
        if self.settings.is_local_stripe_sandbox:
            session_id = f"cs_test_{uuid.uuid4().hex[:24]}"
            pi_id = f"pi_test_{uuid.uuid4().hex[:24]}"
            checkout_url = f"{self.settings.effective_frontend_url}/sandbox/stripe/{session_id}"
            return ProviderCheckoutResult(
                provider_session_id=session_id,
                provider_payment_intent_id=pi_id,
                checkout_url=checkout_url,
                initial_status="pending",
            )

        stripe.api_key = self.settings.STRIPE_SECRET_KEY
        session = stripe.checkout.Session.create(
            mode="payment",
            payment_method_types=["card"],
            line_items=[
                {
                    "price_data": {
                        "currency": payment.currency.lower(),
                        "unit_amount": payment.amount_cents,
                        "product_data": {
                            "name": f"GameTrade Order {order.order_number}",
                        },
                    },
                    "quantity": 1,
                }
            ],
            metadata={"order_id": str(order.id), "payment_id": str(payment.id)},
            success_url=success_url,
            cancel_url=cancel_url,
        )
        return ProviderCheckoutResult(
            provider_session_id=session.id,
            provider_payment_intent_id=getattr(session, "payment_intent", None),
            checkout_url=session.url,
            initial_status="pending",
        )

    async def handle_webhook(
        self,
        raw_body: bytes,
        headers: Mapping[str, str],
    ) -> WebhookEventResult:
        sig_header = ""
        for k, v in headers.items():
            if k.lower() == "stripe-signature":
                sig_header = v
                break

        verify_stripe_signature(raw_body, sig_header, self.settings.STRIPE_WEBHOOK_SECRET)

        try:
            event: dict[str, Any] = json.loads(raw_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise BadRequestError("Некоректний JSON у тілі webhook") from exc

        event_id = str(event.get("id") or "")
        event_type = str(event.get("type") or "")
        data_obj = (event.get("data") or {}).get("object") or {}
        if not event_id or not event_type:
            raise BadRequestError("Подія webhook не містить id або type")

        metadata = data_obj.get("metadata") or {}
        payment_id = metadata.get("payment_id")
        order_id = metadata.get("order_id")
        session_id = data_obj.get("id") if event_type.startswith("checkout.session.") else data_obj.get("session_id")
        pi_id = data_obj.get("payment_intent") or (data_obj.get("id") if event_type.startswith("payment_intent.") else None)

        amount_raw = data_obj.get("amount_total")
        if amount_raw is None:
            amount_raw = data_obj.get("amount")
        amount_cents = int(amount_raw) if amount_raw is not None else None
        currency_raw = data_obj.get("currency")
        currency = str(currency_raw).upper() if currency_raw else None

        failure_reason = None
        if event_type == "checkout.session.completed":
            outcome = "succeeded"
        elif event_type == "checkout.session.expired":
            outcome = "expired"
            failure_reason = "Час платіжної сесії вичерпано"
        elif event_type in {"payment_intent.payment_failed", "charge.failed"}:
            outcome = "failed"
            err = data_obj.get("last_payment_error") or {}
            failure_reason = str(err.get("message") or "Платіж відхилено карткою або банком")
        elif event_type == "checkout.session.async_payment_failed":
            outcome = "failed"
            failure_reason = "Асинхронний платіж не виконано"
        else:
            outcome = "ignored"

        return WebhookEventResult(
            provider=self.provider_name,
            provider_event_id=event_id,
            event_type=event_type,
            outcome=outcome,
            session_id=session_id,
            payment_intent_id=pi_id,
            payment_id=payment_id,
            order_id=order_id,
            amount_cents=amount_cents,
            currency=currency,
            failure_reason=failure_reason,
            raw_payload=event,
        )

    async def refund_payment(
        self,
        payment: Payment,
        amount_cents: int,
        reason: str | None,
    ) -> ProviderRefundResult:
        if self.settings.is_local_stripe_sandbox:
            return ProviderRefundResult(
                provider_refund_id=f"re_test_{uuid.uuid4().hex[:24]}",
                status="succeeded",
            )

        stripe.api_key = self.settings.STRIPE_SECRET_KEY
        refund = stripe.Refund.create(
            payment_intent=payment.provider_payment_intent_id,
            amount=amount_cents,
            reason="requested_by_customer",
            metadata={"payment_id": str(payment.id), "admin_reason": reason or ""},
        )
        return ProviderRefundResult(
            provider_refund_id=refund.id,
            status="succeeded" if refund.status in {"succeeded", "pending"} else "failed",
        )
