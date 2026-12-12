import uuid
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field

class CheckoutRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    order_id: uuid.UUID
    provider: str = Field(default="stripe", pattern="^(stripe|manual)$")

class CheckoutResponse(BaseModel):
    payment_id: uuid.UUID
    order_id: uuid.UUID
    provider: str
    status: str
    amount_cents: int
    currency: str
    checkout_url: str | None = None
    provider_session_id: str | None = None
    instructions: str | None = None

class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    order_id: uuid.UUID
    provider: str
    provider_session_id: str | None = None
    checkout_url: str | None = None
    amount_cents: int
    currency: str
    status: str
    failure_reason: str | None = None
    created_at: datetime
    updated_at: datetime

class RefundOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    payment_id: uuid.UUID
    order_id: uuid.UUID
    initiated_by_user_id: uuid.UUID
    provider_refund_id: str | None = None
    amount_cents: int
    currency: str
    reason: str
    status: str
    created_at: datetime

class SandboxSimulateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action: str = Field(pattern="^(succeed|decline|duplicate|mismatch|expire)$")
    override_amount_cents: int | None = Field(default=None, ge=1)
