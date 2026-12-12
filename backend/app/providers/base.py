from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any, Mapping

from app.models.order import Order
from app.models.payment import Payment

@dataclass
class ProviderCheckoutResult:
    provider_session_id: str | None
    provider_payment_intent_id: str | None
    checkout_url: str | None
    initial_status: str
    instructions: str | None = None

@dataclass
class WebhookEventResult:
    provider: str
    provider_event_id: str
    event_type: str
    outcome: str
    session_id: str | None
    payment_intent_id: str | None
    payment_id: str | None
    order_id: str | None
    amount_cents: int | None
    currency: str | None
    failure_reason: str | None
    raw_payload: dict[str, Any]

@dataclass
class ProviderRefundResult:
    provider_refund_id: str
    status: str

class PaymentProvider(ABC):
    provider_name: str

    @abstractmethod
    async def create_payment(
        self,
        order: Order,
        payment: Payment,
        success_url: str,
        cancel_url: str,
    ) -> ProviderCheckoutResult:
        pass

    @abstractmethod
    async def handle_webhook(
        self,
        raw_body: bytes,
        headers: Mapping[str, str],
    ) -> WebhookEventResult:
        pass

    @abstractmethod
    async def refund_payment(
        self,
        payment: Payment,
        amount_cents: int,
        reason: str | None,
    ) -> ProviderRefundResult:
        pass
