"""Notification models and schemas."""
from sqlalchemy import Column, Integer, String, DateTime, Boolean, ForeignKey
from datetime import datetime, timezone
from pydantic import BaseModel, ConfigDict
from typing import Optional

from src.database import Base


def _utc_now():
    return datetime.now(timezone.utc)


class Notification(Base):
    """In-app notification for users."""
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    booking_id = Column(Integer, ForeignKey("bookings.id"), nullable=True)
    title = Column(String, nullable=False)
    message = Column(String, nullable=False)
    is_read = Column(Boolean, default=False)
    created_at = Column(DateTime, default=_utc_now)


class NotificationResponse(BaseModel):
    """Notification response schema."""
    model_config = ConfigDict(from_attributes=True)
    id: int
    user_id: int
    booking_id: Optional[int]
    title: str
    message: str
    is_read: bool
    created_at: datetime
