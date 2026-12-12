import uuid
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field

class SendMessageRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    body: str = Field(min_length=1, max_length=2000)

class MessageOut(BaseModel):
    id: uuid.UUID
    order_id: uuid.UUID
    sender_id: uuid.UUID
    sender_username: str
    sender_role: str
    sender_badge: str | None = None
    body: str
    is_system: bool
    created_at: datetime

class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    order_id: uuid.UUID | None = None
    event_type: str
    title: str
    body: str
    is_read: bool
    created_at: datetime

class CreateReviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    rating: int = Field(ge=1, le=5)
    comment: str = Field(min_length=3, max_length=1500)

class ReviewOut(BaseModel):
    id: uuid.UUID
    order_id: uuid.UUID
    service_id: uuid.UUID
    customer_id: uuid.UUID
    customer_username: str
    rating: int
    comment: str
    created_at: datetime
