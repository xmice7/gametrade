import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

class AdminGameCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    slug: str = Field(min_length=2, max_length=64, pattern=r"^[a-z0-9-]+$")
    name: str = Field(min_length=2, max_length=120)
    description: str | None = None
    is_active: bool = True

class AdminGameUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = None
    is_active: bool | None = None

class AdminCategoryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    game_id: uuid.UUID
    slug: str = Field(min_length=2, max_length=64, pattern=r"^[a-z0-9-]+$")
    name: str = Field(min_length=2, max_length=120)
    sort_order: int = 0

class AdminCategoryUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=2, max_length=120)
    sort_order: int | None = None

class AdminServiceCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    game_id: uuid.UUID
    category_id: uuid.UUID | None = None
    slug: str = Field(min_length=2, max_length=96, pattern=r"^[a-z0-9-]+$")
    title: str = Field(min_length=2, max_length=160)
    short_description: str = Field(min_length=2, max_length=300)
    description: str = Field(min_length=2)
    pricing_model: str = Field(
        pattern="^(per_unit|range|item_selection|fixed_package|time_based|hybrid)$"
    )
    currency: str = Field(default="USD", min_length=3, max_length=3)
    base_eta_hours: int = Field(default=24, ge=1)
    requires_credentials: bool = True
    is_active: bool = True

class AdminServiceUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category_id: uuid.UUID | None = None
    title: str | None = Field(default=None, min_length=2, max_length=160)
    short_description: str | None = Field(default=None, min_length=2, max_length=300)
    description: str | None = None
    pricing_model: str | None = Field(
        default=None,
        pattern="^(per_unit|range|item_selection|fixed_package|time_based|hybrid)$",
    )
    base_eta_hours: int | None = Field(default=None, ge=1)
    requires_credentials: bool | None = None
    is_active: bool | None = None

class AdminOptionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=1, max_length=64, pattern=r"^[a-z0-9_]+$")
    label: str = Field(min_length=1, max_length=160)
    option_type: str = Field(
        pattern="^(number_range|range_pair|choice|checkbox|multi_select)$"
    )
    group_name: str | None = Field(default=None, max_length=64)
    is_required: bool = False
    min_value: int | None = None
    max_value: int | None = None
    step_value: int | None = Field(default=None, ge=1)
    choices_json: list[dict[str, Any]] | dict[str, Any] | None = None
    disabled_by_package: bool = False
    min_base_amount_cents: int | None = Field(default=None, ge=0)
    min_quantity: int | None = None
    sort_order: int = 0
    is_active: bool = True

class AdminOptionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    label: str | None = Field(default=None, min_length=1, max_length=160)
    is_required: bool | None = None
    min_value: int | None = None
    max_value: int | None = None
    step_value: int | None = Field(default=None, ge=1)
    choices_json: list[dict[str, Any]] | dict[str, Any] | None = None
    disabled_by_package: bool | None = None
    min_base_amount_cents: int | None = Field(default=None, ge=0)
    min_quantity: int | None = None
    sort_order: int | None = None
    is_active: bool | None = None

class AdminPricingRuleCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    option_id: uuid.UUID | None = None
    rule_type: str = Field(
        pattern="^(per_unit|tiered_unit|range_step|item_price|fixed_package|time_rate|"
        "percent_add|flat_add|discount_percent|discount_flat|quality_multiplier|unit_addon)$"
    )
    option_value_code: str | None = Field(default=None, max_length=64)
    range_from: int | None = None
    range_to: int | None = None
    unit_size: int = Field(default=1, ge=1)
    amount_cents: int | None = None
    percent_value: Decimal | None = None
    eta_multiplier: Decimal | None = None
    priority: int = 100
    is_active: bool = True

class AdminPricingRuleUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    amount_cents: int | None = None
    percent_value: Decimal | None = None
    eta_multiplier: Decimal | None = None
    unit_size: int | None = Field(default=None, ge=1)
    range_from: int | None = None
    range_to: int | None = None
    priority: int | None = None
    is_active: bool | None = None

class AdminOptionRuleCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    source_option_id: uuid.UUID
    target_option_id: uuid.UUID
    relation_type: str = Field(pattern="^(excludes|requires|disables_when_value)$")
    condition_json: dict[str, Any] | None = None

class AdminPromoCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=2, max_length=32)
    discount_percent: Decimal | None = None
    discount_flat_cents: int | None = Field(default=None, ge=0)
    min_order_cents: int = Field(default=0, ge=0)
    max_uses: int | None = Field(default=None, ge=1)
    expires_at: datetime | None = None
    is_active: bool = True

class AdminPromoUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    discount_percent: Decimal | None = None
    discount_flat_cents: int | None = Field(default=None, ge=0)
    min_order_cents: int | None = Field(default=None, ge=0)
    max_uses: int | None = Field(default=None, ge=1)
    is_active: bool | None = None

class AdminUserUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role_code: str | None = Field(default=None, pattern="^(customer|booster|administrator)$")
    is_active: bool | None = None
    is_email_verified: bool | None = None

class AssignBoosterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    booster_id: uuid.UUID
    comment: str | None = Field(default=None, max_length=300)

class AdminConfirmPaymentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    comment: str | None = Field(default=None, max_length=300)

class AdminRefundRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    amount_cents: int | None = Field(default=None, ge=1)
    reason: str = Field(min_length=3, max_length=500)

class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    actor_user_id: uuid.UUID | None = None
    actor_username: str | None = None
    action: str
    entity_type: str
    entity_id: str
    old_values_json: dict[str, Any] | None = None
    new_values_json: dict[str, Any] | None = None
    ip_address: str | None = None
    request_id: str | None = None
    created_at: datetime
