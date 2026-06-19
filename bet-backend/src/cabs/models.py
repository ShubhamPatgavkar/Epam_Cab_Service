"""Cabs models and schemas."""
from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey, Date, Time
from datetime import datetime, time, date, timezone
from pydantic import BaseModel, ConfigDict, field_validator
from typing import Optional

from src.database import Base


def _utc_now():
    return datetime.now(timezone.utc)


class Cab(Base):
    """Cab model."""
    __tablename__ = "cabs"

    id = Column(Integer, primary_key=True, index=True)
    cab_number = Column(String, unique=True, index=True, nullable=False)
    capacity = Column(Integer, nullable=False)  # 4 or 7
    cab_type = Column(String)  # bmw, audi, mercedes, etc.
    driver_id = Column(Integer, ForeignKey("drivers.id"), nullable=True)  # default assigned driver
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=_utc_now)


class TimeSlot(Base):
    """Time slot model (pre-defined slots)."""
    __tablename__ = "time_slots"

    id = Column(Integer, primary_key=True, index=True)
    label = Column(String, nullable=True)
    slot_time = Column(Time, nullable=False)
    direction = Column(String, nullable=False)  # metro_to_office or office_to_metro
    is_active = Column(Boolean, default=True)


class CabSlot(Base):
    """Cab slot model (combination of cab, time slot, and date)."""
    __tablename__ = "cab_slots"

    id = Column(Integer, primary_key=True, index=True)
    cab_id = Column(Integer, ForeignKey("cabs.id"), nullable=False)
    time_slot_id = Column(Integer, ForeignKey("time_slots.id"), nullable=False)
    driver_id = Column(Integer, ForeignKey("drivers.id"), nullable=True)
    slot_date = Column(Date, nullable=False)
    slot_time = Column(Time)  # Can be modified by supervisor
    current_capacity = Column(Integer, default=0)
    max_capacity = Column(Integer, nullable=False)
    status = Column(String, default="active")  # active, cancelled
    locked_for_client = Column(String, nullable=True, default=None)
    created_at = Column(DateTime, default=_utc_now)
    updated_at = Column(DateTime, default=_utc_now, onupdate=_utc_now)


class SystemConfig(Base):
    """System configuration."""
    __tablename__ = "system_config"

    id = Column(Integer, primary_key=True, index=True)
    config_key = Column(String, unique=True, index=True, nullable=False)
    config_value = Column(String, nullable=False)
    description = Column(String)
    updated_at = Column(DateTime, default=_utc_now, onupdate=_utc_now)


# Pydantic Schemas

class CabResponse(BaseModel):
    """Cab response schema."""
    model_config = ConfigDict(from_attributes=True)
    id: int
    cab_number: str
    capacity: int
    cab_type: Optional[str] = None
    driver_id: Optional[int] = None
    is_active: bool


class TimeSlotResponse(BaseModel):
    """Time slot response schema."""
    id: int
    label: Optional[str] = None
    slot_time: str
    direction: str
    is_active: bool = True

    model_config = ConfigDict(from_attributes=True)

    @field_validator("slot_time", mode="before")
    @classmethod
    def _slot_time_str(cls, v):
        if hasattr(v, "isoformat"):
            return v.isoformat() if v else ""
        return str(v) if v is not None else ""


class CabSlotResponse(BaseModel):
    """Cab slot response schema."""
    model_config = ConfigDict(from_attributes=True)
    id: int
    cab_id: int
    time_slot_id: int
    driver_id: Optional[int]
    slot_date: str
    slot_time: str
    current_capacity: int
    max_capacity: int
    status: str
    locked_for_client: Optional[str] = None

    @field_validator("slot_time", mode="before")
    @classmethod
    def _slot_time_str(cls, v):
        if hasattr(v, "isoformat"):
            return v.isoformat() if v else ""
        return str(v) if v is not None else ""

    @field_validator("slot_date", mode="before")
    @classmethod
    def _slot_date_str(cls, v):
        if hasattr(v, "isoformat"):
            return v.isoformat()
        return str(v) if v is not None else ""
