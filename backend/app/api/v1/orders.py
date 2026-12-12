import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_roles
from app.core.database import get_db
from app.models.user import User
from app.schemas.order import (
    BoosterProgressUpdateRequest,
    BoosterStatusUpdateRequest,
    CancelOrderRequest,
    CreateOrderRequest,
    OrderDetailOut,
    OrderSummaryOut,
)
from app.services.order_service import OrderService

router = APIRouter(prefix="/orders", tags=["Orders"])

@router.post("", response_model=OrderDetailOut, status_code=status.HTTP_201_CREATED)
async def create_order(
    payload: CreateOrderRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await OrderService(db).create_order(current_user, payload)

@router.get("/my", response_model=list[OrderSummaryOut])
async def list_my_orders(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await OrderService(db).list_customer_orders(current_user)

@router.get("/assigned", response_model=list[OrderSummaryOut])
async def list_assigned_orders(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await OrderService(db).list_booster_orders(current_user)

@router.get("/{order_id}", response_model=OrderDetailOut)
async def get_order_detail(
    order_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await OrderService(db).get_order_detail(order_id, current_user)

@router.post("/{order_id}/cancel", response_model=OrderDetailOut)
async def cancel_order(
    order_id: uuid.UUID,
    payload: CancelOrderRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    reason = payload.reason if payload else None
    return await OrderService(db).cancel_order(order_id, current_user, reason=reason)

@router.patch("/{order_id}/status", response_model=OrderDetailOut)
async def booster_update_status(
    order_id: uuid.UUID,
    payload: BoosterStatusUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await OrderService(db).booster_update_status(order_id, current_user, payload)

@router.patch("/{order_id}/progress", response_model=OrderDetailOut)
async def booster_update_progress(
    order_id: uuid.UUID,
    payload: BoosterProgressUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await OrderService(db).booster_update_progress(order_id, current_user, payload)

@router.post("/{order_id}/seller-deliver", response_model=OrderDetailOut)
async def seller_mark_delivered(
    order_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await OrderService(db).seller_mark_delivered(order_id, current_user)

@router.post("/{order_id}/confirm", response_model=OrderDetailOut)
async def confirm_order_completion(
    order_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await OrderService(db).confirm_order_completion(order_id, current_user)
