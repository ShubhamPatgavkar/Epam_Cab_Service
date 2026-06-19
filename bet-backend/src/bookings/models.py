"""Bookings models and schemas for cab booking system."""
from sqlalchemy import Column, Integer, String, DateTime, ForeignKey
from datetime import datetime, timezone
from pydantic import BaseModel, ConfigDict
from typing import Optional

from src.database import Base


def _utc_now():
    return datetime.now(timezone.utc)


class Booking(Base):
    """Booking model."""
    __tablename__ = "bookings"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    cab_slot_id = Column(Integer, ForeignKey("cab_slots.id"), nullable=False)
    status = Column(String, default="confirmed")  # confirmed, cancelled, completed
    booked_at = Column(DateTime, default=_utc_now)
    cancelled_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=_utc_now)


# Pydantic Schemas

class BookingCreate(BaseModel):
    """Create booking schema."""
    time_slot_id: int
    slot_date: str  # YYYY-MM-DD format
    direction: str  # metro_to_office or office_to_metro


class BookingResponse(BaseModel):
    """Booking response schema."""
    model_config = ConfigDict(from_attributes=True)
    id: int
    employee_id: int
    cab_slot_id: int
    status: str
    booked_at: datetime
    cancelled_at: Optional[datetime]


class BookingWithDetailsResponse(BaseModel):
    """Booking response with slot/cab details for frontend."""
    model_config = ConfigDict(from_attributes=True)
    id: int
    employee_id: int
    cab_slot_id: int
    status: str
    booked_at: datetime
    cancelled_at: Optional[datetime]
    slot_date: Optional[str] = None
    slot_time: Optional[str] = None
    direction: Optional[str] = None
    cab_number: Optional[str] = None
    time_slot_id: Optional[int] = None


class AvailableSlotResponse(BaseModel):
    """Available slot response schema."""
    time_slot_id: int
    slot_time: str
    direction: str
    available_cabs: int
    can_book: bool


class CancelBookingRequest(BaseModel):
    """Cancel booking request schema."""
    booking_id: int
