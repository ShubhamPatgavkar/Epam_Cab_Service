"""User models and schemas for cab booking system."""
from sqlalchemy import Column, Integer, String, Boolean, DateTime
from datetime import datetime, timezone
from pydantic import BaseModel, ConfigDict, EmailStr
from typing import Optional

from src.database import Base


def _utc_now():
    """Timezone-aware UTC now for SQLAlchemy defaults."""
    return datetime.now(timezone.utc)


class User(Base):
    """Unified user model (employees and supervisors merged)."""
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    name = Column(String, nullable=False)
    employee_id = Column(String, unique=True, index=True, nullable=True)  # Future if we get the emp id from the DATABASE
    role = Column(String, default="employee")  # employee, admin, supervisor
    is_active = Column(Boolean, default=True)
    last_login = Column(DateTime, nullable=True)


class Driver(Base):
    """Driver. this is hardcoded."""
    __tablename__ = "drivers"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    phone_number = Column(String, unique=True, index=True, nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=_utc_now)


class OtpCode(Base):
    """OTP code for passwordless email login. One active OTP per email.
    Optional name/employee_id used for signup flow so verify can create User with them.
    """
    __tablename__ = "otp_codes"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, index=True, nullable=False)
    otp_hash = Column(String, nullable=False)
    expires_at = Column(DateTime, nullable=False)
    created_at = Column(DateTime, default=_utc_now)
    name = Column(String, nullable=True)  # signup: store for verify
    employee_id = Column(String, nullable=True)  # signup: store for verify


class UserResponse(BaseModel):
    """User response schema."""
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: str
    name: str
    employee_id: Optional[str]
    role: str
    is_active: bool
    last_login: Optional[datetime]


class SupervisorCreate(BaseModel):
    """Create supervisor schema (passwordless; no password_hash)."""
    email: EmailStr
    name: str
    employee_id: Optional[str] = None


class SupervisorResponse(BaseModel):
    """Supervisor response schema."""
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: str
    name: str
    employee_id: Optional[str] = None
    is_active: bool


class DriverCreate(BaseModel):
    """Create driver schema."""
    name: str
    phone_number: str


class DriverResponse(BaseModel):
    """Driver response schema."""
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    phone_number: str
    is_active: bool
    created_at: datetime
