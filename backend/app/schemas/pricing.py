import uuid
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

class PriceCalculateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    service_id: uuid.UUID | None = None
    service_slug: str | None = None
    configuration: dict[str, Any] = Field(default_factory=dict)
    promo_code: str | None = Field(default=None, max_length=32)

class PriceLineItem(BaseModel):
    code: str
    label: str
    rule_type: str
    amount_cents: int

class PriceBreakdownOut(BaseModel):
    service_id: uuid.UUID
    service_slug: str
    service_title: str
    pricing_model: str
    currency: str
    base_price_cents: int
    quality_delta_cents: int
    modifiers_total_cents: int
    discount_cents: int
    promo_discount_cents: int
    total_price_cents: int
    estimated_hours: int
    promo_code_applied: str | None = None
    items: list[PriceLineItem]
    normalized_config: dict[str, Any]
