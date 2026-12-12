import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

def utcnow() -> datetime:
    return datetime.now(timezone.utc)

class Order(Base):
    __tablename__ = "orders"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    order_number: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    customer_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    booster_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    service_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("services.id"), nullable=False)
    promo_code_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("promo_codes.id"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="awaiting_payment")
    total_price_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    booster_commission_percent: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=70)
    booster_earnings_cents: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="USD")
    progress_percent: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    credentials_encrypted: Mapped[str | None] = mapped_column(Text, nullable=True)
    customer_comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    customer = relationship("User", foreign_keys=[customer_id])
    booster = relationship("User", foreign_keys=[booster_id])
    service = relationship("Service")
    promo_code = relationship("PromoCode")
    snapshot: Mapped["OrderConfigurationSnapshot | None"] = relationship(
        back_populates="order", uselist=False, cascade="all, delete-orphan"
    )
    status_history: Mapped[list["OrderStatusHistory"]] = relationship(
        back_populates="order", cascade="all, delete-orphan", order_by="OrderStatusHistory.created_at"
    )
    payments = relationship("Payment", back_populates="order")
    messages = relationship("Message", back_populates="order", cascade="all, delete-orphan")
    review = relationship("Review", back_populates="order", uselist=False)

    __table_args__ = (
        CheckConstraint(
            "status IN ('awaiting_payment', 'paid', 'assigned', 'in_progress', "
            "'completed', 'cancelled', 'refunded')",
            name="ck_orders_status",
        ),
        CheckConstraint("total_price_cents >= 0", name="ck_orders_total_nonneg"),
        CheckConstraint("booster_commission_percent BETWEEN 0 AND 100", name="ck_orders_commission_range"),
        CheckConstraint("booster_earnings_cents >= 0", name="ck_orders_earnings_nonneg"),
        CheckConstraint("progress_percent BETWEEN 0 AND 100", name="ck_orders_progress_range"),
        Index("ix_orders_customer_created", "customer_id", "created_at"),
        Index("ix_orders_booster_status", "booster_id", "status"),
        Index(
            "ix_orders_status_expires_at",
            "status",
            "expires_at",
            postgresql_where=text("status = 'awaiting_payment'"),
        ),
    )

class OrderConfigurationSnapshot(Base):
    __tablename__ = "order_configuration_snapshots"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    order_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("orders.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    service_title: Mapped[str] = mapped_column(String(160), nullable=False)
    pricing_model: Mapped[str] = mapped_column(String(32), nullable=False)
    selected_options_json: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    price_breakdown_json: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    base_price_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    modifiers_total_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    discount_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    total_price_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    estimated_hours: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    order: Mapped["Order"] = relationship(back_populates="snapshot")

class OrderStatusHistory(Base):
    __tablename__ = "order_status_history"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    order_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("orders.id", ondelete="CASCADE"), nullable=False
    )
    from_status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    to_status: Mapped[str] = mapped_column(String(32), nullable=False)
    changed_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    order: Mapped["Order"] = relationship(back_populates="status_history")
    changed_by = relationship("User")

    __table_args__ = (Index("ix_order_status_history_order_created", "order_id", "created_at"),)
