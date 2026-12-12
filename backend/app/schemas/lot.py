import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

class LotCreateRequest(BaseModel):
    game_slug: str = Field(min_length=1, max_length=64)
    category_slug: str | None = Field(default=None, max_length=64)
    title: str = Field(min_length=3, max_length=160)
    description: str = Field(default="", max_length=5000)
    post_payment_message: str | None = Field(default=None, max_length=3000)
    image_url: str | None = Field(default=None, max_length=2_000_000)
    auto_delivery: bool = False
    delivery_items: list[str] = Field(default_factory=list)
    stock_quantity: int | None = Field(default=1, ge=0, le=100_000)
    price_cents: int = Field(ge=10, le=100_000_000)
    is_active: bool = True

class LotUpdateRequest(BaseModel):
    category_slug: str | None = Field(default=None, max_length=64)
    title: str | None = Field(default=None, min_length=3, max_length=160)
    description: str | None = Field(default=None, max_length=5000)
    post_payment_message: str | None = Field(default=None, max_length=3000)
    image_url: str | None = Field(default=None, max_length=2_000_000)
    auto_delivery: bool | None = None
    delivery_items: list[str] | None = None
    stock_quantity: int | None = Field(default=None, ge=0, le=100_000)
    price_cents: int | None = Field(default=None, ge=10, le=100_000_000)
    is_active: bool | None = None

class LotOut(BaseModel):
    id: uuid.UUID
    slug: str
    game_slug: str
    game_name: str
    category_slug: str | None = None
    category_name: str | None = None
    title: str
    description: str
    post_payment_message: str | None = None
    image_url: str | None = None
    auto_delivery: bool
    delivery_items: list[str] = Field(default_factory=list)
    stock_quantity: int | None = None
    price_cents: int
    is_active: bool
    orders_count: int = 0
    created_at: datetime

class FinanceTransactionOut(BaseModel):
    id: uuid.UUID
    order_number: str
    title: str
    direction: Literal["sale", "purchase"]
    status: str
    gross_cents: int
    net_cents: int
    counterparty: str | None = None
    created_at: datetime

class FinancesSummaryOut(BaseModel):
    available_earnings_cents: int
    escrow_earnings_cents: int
    total_spent_cents: int
    completed_sales_count: int
    active_lots_count: int
    transactions: list[FinanceTransactionOut]
