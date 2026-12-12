import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.schemas.communication import CreateReviewRequest, ReviewOut
from app.services.review_service import ReviewService

router = APIRouter(tags=["Reviews"])

@router.get("/catalog/services/{service_id}/reviews", response_model=list[ReviewOut])
async def list_service_reviews(service_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    return await ReviewService(db).list_service_reviews(service_id)

@router.post(
    "/orders/{order_id}/review",
    response_model=ReviewOut,
    status_code=status.HTTP_201_CREATED,
)
async def create_order_review(
    order_id: uuid.UUID,
    payload: CreateReviewRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await ReviewService(db).create_order_review(order_id, current_user, payload)
