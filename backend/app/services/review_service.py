import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError
from app.models.communication import Message, Review
from app.models.order import Order
from app.models.user import User
from app.schemas.communication import CreateReviewRequest, ReviewOut
from app.services.sse_bus import sse_bus

class ReviewService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def list_service_reviews(self, service_id: uuid.UUID) -> list[ReviewOut]:
        rows = (
            await self.db.execute(
                select(Review)
                .options(joinedload(Review.customer))
                .where(Review.service_id == service_id)
                .order_by(Review.created_at.desc())
            )
        ).scalars().all()
        return [
            ReviewOut(
                id=r.id,
                order_id=r.order_id,
                service_id=r.service_id,
                customer_id=r.customer_id,
                customer_username=r.customer.username,
                rating=r.rating,
                comment=r.comment,
                created_at=r.created_at,
            )
            for r in rows
        ]

    async def create_order_review(
        self, order_id: uuid.UUID, customer: User, payload: CreateReviewRequest
    ) -> ReviewOut:
        order = await self.db.get(Order, order_id)
        if not order:
            raise NotFoundError("Замовлення не знайдено")
        if order.customer_id != customer.id:
            raise ForbiddenError("Відгук може залишити лише власник замовлення")
        if order.status != "completed":
            raise ConflictError("Відгук дозволено залишати лише для завершених замовлень")

        existing = await self.db.scalar(select(Review).where(Review.order_id == order.id))
        if existing:
            raise ConflictError("Відгук для цього замовлення вже залишено")

        review = Review(
            order_id=order.id,
            service_id=order.service_id,
            customer_id=customer.id,
            rating=payload.rating,
            comment=payload.comment.strip(),
        )
        self.db.add(review)
        self.db.add(
            Message(
                order_id=order.id,
                sender_id=customer.id,
                body=f"Покупець {customer.username} залишив відгук до замовлення #{order.order_number} (оцінка {payload.rating}/5).",
                is_system=True,
            )
        )
        await self.db.commit()
        await self.db.refresh(review)
        await sse_bus.publish(order.id, "message", {"type": "review_created"})

        return ReviewOut(
            id=review.id,
            order_id=review.order_id,
            service_id=review.service_id,
            customer_id=review.customer_id,
            customer_username=customer.username,
            rating=review.rating,
            comment=review.comment,
            created_at=review.created_at,
        )
