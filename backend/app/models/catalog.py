import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

def utcnow() -> datetime:
    return datetime.now(timezone.utc)

class Game(Base):
    __tablename__ = "games"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    slug: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    categories: Mapped[list["Category"]] = relationship(back_populates="game", cascade="all, delete-orphan")
    services: Mapped[list["Service"]] = relationship(back_populates="game")

class Category(Base):
    __tablename__ = "categories"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    game_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("games.id", ondelete="CASCADE"), nullable=False
    )
    slug: Mapped[str] = mapped_column(String(64), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    game: Mapped["Game"] = relationship(back_populates="categories")
    services: Mapped[list["Service"]] = relationship(back_populates="category")

    __table_args__ = (UniqueConstraint("game_id", "slug", name="uq_categories_game_slug"),)

class Service(Base):
    __tablename__ = "services"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    game_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("games.id"), nullable=False)
    category_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("categories.id"), nullable=True
    )
    slug: Mapped[str] = mapped_column(String(96), unique=True, nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    short_description: Mapped[str] = mapped_column(String(300), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    pricing_model: Mapped[str] = mapped_column(String(32), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="USD")
    base_eta_hours: Mapped[int] = mapped_column(Integer, nullable=False, default=24)
    requires_credentials: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    seller_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    post_payment_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    image_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    auto_delivery: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    delivery_items_json: Mapped[list[str] | None] = mapped_column(JSONB, nullable=True)
    stock_quantity: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    game: Mapped["Game"] = relationship(back_populates="services")
    category: Mapped["Category | None"] = relationship(back_populates="services")
    seller = relationship("User", foreign_keys=[seller_id])
    options: Mapped[list["ServiceOption"]] = relationship(
        back_populates="service", cascade="all, delete-orphan", order_by="ServiceOption.sort_order"
    )
    pricing_rules: Mapped[list["ServicePricingRule"]] = relationship(
        back_populates="service", cascade="all, delete-orphan", order_by="ServicePricingRule.priority"
    )
    option_rules: Mapped[list["ServiceOptionRule"]] = relationship(
        back_populates="service", cascade="all, delete-orphan"
    )

    __table_args__ = (
        CheckConstraint(
            "pricing_model IN ('per_unit', 'range', 'item_selection', 'fixed_package', 'time_based', 'hybrid')",
            name="ck_services_pricing_model",
        ),
        CheckConstraint("base_eta_hours > 0", name="ck_services_base_eta_positive"),
        Index("ix_services_game_active_category", "game_id", "is_active", "category_id"),
        Index("ix_services_seller_id", "seller_id"),
    )

class ServiceOption(Base):
    __tablename__ = "service_options"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    service_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("services.id", ondelete="CASCADE"), nullable=False
    )
    code: Mapped[str] = mapped_column(String(64), nullable=False)
    label: Mapped[str] = mapped_column(String(160), nullable=False)
    option_type: Mapped[str] = mapped_column(String(32), nullable=False)
    group_name: Mapped[str | None] = mapped_column(String(64), nullable=True)
    is_required: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    min_value: Mapped[int | None] = mapped_column(Integer, nullable=True)
    max_value: Mapped[int | None] = mapped_column(Integer, nullable=True)
    step_value: Mapped[int | None] = mapped_column(Integer, nullable=True)
    choices_json: Mapped[list[dict[str, Any]] | dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    disabled_by_package: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    min_base_amount_cents: Mapped[int | None] = mapped_column(Integer, nullable=True)
    min_quantity: Mapped[int | None] = mapped_column(Integer, nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    service: Mapped["Service"] = relationship(back_populates="options")
    pricing_rules: Mapped[list["ServicePricingRule"]] = relationship(back_populates="option")

    __table_args__ = (
        UniqueConstraint("service_id", "code", name="uq_service_options_service_code"),
        CheckConstraint(
            "option_type IN ('number_range', 'range_pair', 'choice', 'checkbox', 'multi_select')",
            name="ck_service_options_type",
        ),
        CheckConstraint("step_value IS NULL OR step_value > 0", name="ck_service_options_step_positive"),
        CheckConstraint(
            "min_base_amount_cents IS NULL OR min_base_amount_cents >= 0",
            name="ck_service_options_min_base_nonneg",
        ),
        Index("ix_service_options_service_sort", "service_id", "is_active", "sort_order"),
    )

class ServicePricingRule(Base):
    __tablename__ = "service_pricing_rules"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    service_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("services.id", ondelete="CASCADE"), nullable=False
    )
    option_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("service_options.id", ondelete="CASCADE"), nullable=True
    )
    rule_type: Mapped[str] = mapped_column(String(32), nullable=False)
    option_value_code: Mapped[str | None] = mapped_column(String(64), nullable=True)
    range_from: Mapped[int | None] = mapped_column(Integer, nullable=True)
    range_to: Mapped[int | None] = mapped_column(Integer, nullable=True)
    unit_size: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    amount_cents: Mapped[int | None] = mapped_column(Integer, nullable=True)
    percent_value: Mapped[Decimal | None] = mapped_column(Numeric(8, 4), nullable=True)
    eta_multiplier: Mapped[Decimal | None] = mapped_column(Numeric(6, 4), nullable=True)
    priority: Mapped[int] = mapped_column(Integer, nullable=False, default=100)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    service: Mapped["Service"] = relationship(back_populates="pricing_rules")
    option: Mapped["ServiceOption | None"] = relationship(back_populates="pricing_rules")

    __table_args__ = (
        CheckConstraint(
            "rule_type IN ('per_unit', 'tiered_unit', 'range_step', 'item_price', 'fixed_package', "
            "'time_rate', 'percent_add', 'flat_add', 'discount_percent', 'discount_flat', "
            "'quality_multiplier', 'unit_addon')",
            name="ck_service_pricing_rules_type",
        ),
        CheckConstraint("unit_size > 0", name="ck_service_pricing_rules_unit_size_positive"),
        Index("ix_service_pricing_rules_service_active", "service_id", "is_active", "priority"),
    )

class ServiceOptionRule(Base):
    __tablename__ = "service_option_rules"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    service_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("services.id", ondelete="CASCADE"), nullable=False
    )
    source_option_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("service_options.id", ondelete="CASCADE"), nullable=False
    )
    target_option_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("service_options.id", ondelete="CASCADE"), nullable=False
    )
    relation_type: Mapped[str] = mapped_column(String(32), nullable=False)
    condition_json: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)

    service: Mapped["Service"] = relationship(back_populates="option_rules")
    source_option: Mapped["ServiceOption"] = relationship(foreign_keys=[source_option_id])
    target_option: Mapped["ServiceOption"] = relationship(foreign_keys=[target_option_id])

    __table_args__ = (
        CheckConstraint(
            "relation_type IN ('excludes', 'requires', 'disables_when_value')",
            name="ck_service_option_rules_relation",
        ),
        CheckConstraint("source_option_id <> target_option_id", name="ck_service_option_rules_no_self"),
    )

class PromoCode(Base):
    __tablename__ = "promo_codes"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    discount_percent: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), nullable=True)
    discount_flat_cents: Mapped[int | None] = mapped_column(Integer, nullable=True)
    min_order_cents: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    max_uses: Mapped[int | None] = mapped_column(Integer, nullable=True)
    used_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
