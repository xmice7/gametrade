import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any

from pydantic import BaseModel, ConfigDict

class GameOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    slug: str
    name: str
    description: str | None = None
    is_active: bool

class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    game_id: uuid.UUID
    slug: str
    name: str
    sort_order: int

class ServiceOptionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    code: str
    label: str
    option_type: str
    group_name: str | None = None
    is_required: bool
    min_value: int | None = None
    max_value: int | None = None
    step_value: int | None = None
    choices_json: list[dict[str, Any]] | dict[str, Any] | None = None
    disabled_by_package: bool
    min_base_amount_cents: int | None = None
    min_quantity: int | None = None
    sort_order: int

class ServicePricingRuleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    option_id: uuid.UUID | None = None
    rule_type: str
    option_value_code: str | None = None
    range_from: int | None = None
    range_to: int | None = None
    unit_size: int
    amount_cents: int | None = None
    percent_value: Decimal | None = None
    eta_multiplier: Decimal | None = None
    priority: int

class ServiceOptionRuleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    source_option_id: uuid.UUID
    target_option_id: uuid.UUID
    relation_type: str
    condition_json: dict[str, Any] | None = None

class ServiceSummaryOut(BaseModel):
    id: uuid.UUID
    game_id: uuid.UUID
    game_slug: str
    game_name: str
    category_id: uuid.UUID | None = None
    category_slug: str | None = None
    category_name: str | None = None
    slug: str
    title: str
    short_description: str
    pricing_model: str
    currency: str
    base_eta_hours: int
    requires_credentials: bool
    seller_id: uuid.UUID | None = None
    seller_username: str | None = None
    seller_badge: str | None = None
    seller_avatar_url: str | None = None
    image_url: str | None = None
    auto_delivery: bool = False
    stock_quantity: int | None = None
    min_price_cents: int | None = None
    avg_rating: float = 0.0
    reviews_count: int = 0

class ServiceDetailOut(ServiceSummaryOut):
    description: str
    created_at: datetime
    options: list[ServiceOptionOut]
    pricing_rules: list[ServicePricingRuleOut]
    option_rules: list[ServiceOptionRuleOut]

class PaginatedServicesOut(BaseModel):
    items: list[ServiceSummaryOut]
    total: int
    page: int
    page_size: int
