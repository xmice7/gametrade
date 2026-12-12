import uuid
from typing import Mapping

from app.core.exceptions import BadRequestError
from app.models.order import Order
from app.models.payment import Payment
from app.providers.base import (
    PaymentProvider,
    ProviderCheckoutResult,
    ProviderRefundResult,
    WebhookEventResult,
)

class ManualPaymentProvider(PaymentProvider):

    provider_name = "manual"

    async def create_payment(
        self,
        order: Order,
        payment: Payment,
        success_url: str,
        cancel_url: str,
    ) -> ProviderCheckoutResult:
        ref_code = f"MANUAL-{order.order_number}"
        return ProviderCheckoutResult(
            provider_session_id=ref_code,
            provider_payment_intent_id=None,
            checkout_url=None,
            initial_status="pending_manual",
            instructions=(
                f"Тестовий рахунок {ref_code}: сума ${payment.amount_cents / 100:.2f} {payment.currency}. "
                f"Очікуйте ручного підтвердження адміністратором."
            ),
        )

    async def handle_webhook(
        self,
        raw_body: bytes,
        headers: Mapping[str, str],
    ) -> WebhookEventResult:
        raise BadRequestError("Manual provider does not accept external webhooks")

    async def refund_payment(
        self,
        payment: Payment,
        amount_cents: int,
        reason: str | None,
    ) -> ProviderRefundResult:
        return ProviderRefundResult(
            provider_refund_id=f"manual_refund_{uuid.uuid4().hex[:16]}",
            status="succeeded",
        )
