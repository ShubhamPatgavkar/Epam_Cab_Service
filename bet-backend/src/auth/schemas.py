"""Authentication Pydantic schemas."""
from pydantic import BaseModel, ConfigDict
from typing import Optional


class TokenResponse(BaseModel):
    """JWT token response schema."""
    access_token: str
    token_type: str = "bearer"
    expires_in: int


class UserInfo(BaseModel):
    """Current user information schema."""
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: str
    name: str
    employee_id: Optional[str]
    role: str
    is_active: bool


class RegisterRequest(BaseModel):
    """User registration schema."""
    email: str
    name: str
    password: str
    employee_id: Optional[str] = None


class LoginRequest(BaseModel):
    """User login schema (legacy; prefer OTP)."""
    email: str
    password: str


class SendOtpRequest(BaseModel):
    """Request OTP for passwordless login."""
    email: str


class VerifyOtpRequest(BaseModel):
    """Verify OTP and get JWT."""
    email: str
    code: str


class SignupSendOtpRequest(BaseModel):
    """Request OTP for signup (register)."""
    email: str
    name: str
    employee_id: str


class SignupVerifyRequest(BaseModel):
    """Verify signup OTP and get JWT (same as VerifyOtpRequest)."""
    email: str
    code: str


class SSOCallbackRequest(BaseModel):
    """SSO callback request schema (for development)."""
    code: Optional[str] = None
    email: Optional[str] = None
    name: Optional[str] = None
    employee_id: Optional[str] = None
