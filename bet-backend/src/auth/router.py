"""Auth API routes: signup (send-otp, verify), login and logout live under user router."""
from fastapi import APIRouter, Depends, HTTPException, status
from src.auth.schemas import SignupSendOtpRequest, SignupVerifyRequest, TokenResponse
from src.auth.service import AuthService
from src.database import get_db

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/signup/send-otp")
async def signup_send_otp(data: SignupSendOtpRequest, db=Depends(get_db)):
    """Request OTP for signup. Sends a one-time code to the given email; name and employee_id stored for verify step."""
    ok = await AuthService.send_otp_for_signup(
        data.email, data.name, data.employee_id, db
    )
    if not ok:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid email/name/employee_id or failed to send OTP",
        )
    return {"message": "OTP sent"}


@router.post("/signup/verify", response_model=TokenResponse)
async def signup_verify(data: SignupVerifyRequest, db=Depends(get_db)):
    """Verify signup OTP and return JWT. Creates user with name and employee_id from signup step."""
    token = await AuthService.verify_otp_for_signup(data.email, data.code, db)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired OTP",
        )
    return token
