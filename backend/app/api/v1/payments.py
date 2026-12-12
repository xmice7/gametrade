import uuid

from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.schemas.payment import (
    CheckoutRequest,
    CheckoutResponse,
    PaymentOut,
    SandboxSimulateRequest,
)
from app.services.payment_service import PaymentService

router = APIRouter(tags=["Payments & Webhooks"])

@router.post("/payments/checkout", response_model=CheckoutResponse)
async def create_checkout(
    payload: CheckoutRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await PaymentService(db).create_checkout(current_user, payload)

@router.get("/payments/order/{order_id}", response_model=list[PaymentOut])
async def list_order_payments(
    order_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await PaymentService(db).list_order_payments(order_id, current_user)

@router.post("/webhooks/stripe")
async def stripe_webhook(request: Request, db: AsyncSession = Depends(get_db)):
    raw_body = await request.body()
    return await PaymentService(db).handle_provider_webhook("stripe", raw_body, request.headers)

@router.get("/payments/sandbox/session/{session_id}")
async def get_sandbox_session(session_id: str, db: AsyncSession = Depends(get_db)):
    return await PaymentService(db).get_sandbox_session_info(session_id)

@router.post("/payments/sandbox/session/{session_id}/simulate")
async def simulate_sandbox_payment(
    session_id: str,
    payload: SandboxSimulateRequest,
    db: AsyncSession = Depends(get_db),
):
    return await PaymentService(db).simulate_sandbox_webhook(
        session_id=session_id,
        action=payload.action,
        override_amount_cents=payload.override_amount_cents,
    )
