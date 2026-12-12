import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

class GameCredentialsIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    game_login: str = Field(min_length=2, max_length=120)
    game_password: str = Field(min_length=2, max_length=120)
    server_region: str = Field(default="EU", min_length=1, max_length=32)
    notes: str | None = Field(default=None, max_length=300)

class CreateOrderRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    service_id: uuid.UUID | None = None
    service_slug: str | None = None
    configuration: dict[str, Any] = Field(default_factory=dict)
    promo_code: str | None = Field(default=None, max_length=32)
    credentials: GameCredentialsIn | None = None
    customer_comment: str | None = Field(default=None, max_length=1000)

class CancelOrderRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: str | None = Field(default=None, max_length=300)

class BoosterStatusUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: str = Field(pattern="^(in_progress|completed)$")
    comment: str | None = Field(default=None, max_length=300)

class BoosterProgressUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    progress_percent: int = Field(ge=0, le=100)
    comment: str | None = Field(default=None, max_length=300)

class OrderSnapshotOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    service_title: str
    pricing_model: str
    selected_options_json: dict[str, Any]
    price_breakdown_json: dict[str, Any]
    base_price_cents: int
    modifiers_total_cents: int
    discount_cents: int
    total_price_cents: int
    estimated_hours: int

class OrderStatusHistoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    from_status: str | None = None
    to_status: str
    changed_by_user_id: uuid.UUID | None = None
    changed_by_username: str | None = None
    comment: str | None = None
    created_at: datetime

class OrderSummaryOut(BaseModel):
    id: uuid.UUID
    order_number: str
    service_id: uuid.UUID
    service_slug: str | None = None
    service_title: str
    customer_id: uuid.UUID
    customer_username: str | None = None
    booster_id: uuid.UUID | None = None
    booster_username: str | None = None
    status: str
    total_price_cents: int
    booster_commission_percent: int
    booster_earnings_cents: int
    currency: str
    progress_percent: int
    expires_at: datetime
    paid_at: datetime | None = None
    completed_at: datetime | None = None
    created_at: datetime

class OrderDetailOut(OrderSummaryOut):
    customer_comment: str | None = None
    credentials: dict[str, Any] | None = None
    has_credentials_stored: bool = False
    has_review: bool = False
    snapshot: OrderSnapshotOut | None = None
    status_history: list[OrderStatusHistoryOut] = Field(default_factory=list)
