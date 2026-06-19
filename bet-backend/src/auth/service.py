"""Authentication business logic."""
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional
from jose import JWTError, jwt
from src.auth.otp import generate_otp
from src.users.models import User, OtpCode
from src.users.service import UserService
from src.auth.schemas import TokenResponse, UserInfo
from src.auth.utils import verify_password, hash_password
from src.config import settings
from src.email.service import EmailService


class AuthService:
    """Authentication service for SSO-based authentication."""

    @staticmethod
    async def get_or_create_employee_from_sso(
        email: str,
        name: str,
        employee_id: str,
        db
    ) -> User:
        """Get or create employee from SSO data (auto-registration)."""
        return await UserService.get_or_create_employee_from_sso(
            email=email,
            name=name,
            employee_id=employee_id,
            db=db
        )

    @staticmethod
    async def create_access_token(user: User) -> TokenResponse:
        """Create JWT access token for user."""
        expire = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_expire_minutes)
        
        payload = {
            "sub": str(user.id),
            "email": user.email,
            "role": user.role,
            "exp": expire
        }
        
        token = jwt.encode(
            payload,
            settings.jwt_secret_key,
            algorithm=settings.jwt_algorithm
        )
        
        return TokenResponse(
            access_token=token,
            token_type="bearer",
            expires_in=settings.access_token_expire_minutes * 60
        )

    @staticmethod
    async def verify_token(token: str) -> Optional[dict]:
        """Verify JWT token and return payload."""
        try:
            payload = jwt.decode(
                token,
                settings.jwt_secret_key,
                algorithms=[settings.jwt_algorithm]
            )
            return payload
        except JWTError:
            return None

    @staticmethod
    async def get_user_from_token(token: str, db) -> Optional[User]:
        """Get user from JWT token."""
        payload = await AuthService.verify_token(token)
        if not payload:
            return None
        
        user_id = payload.get("sub")
        if not user_id:
            return None
        
        return await UserService.get_employee_by_id(int(user_id), db)

    @staticmethod
    async def send_otp(email: str, db) -> bool:
        """Generate OTP, store hash, send email. One active OTP per email (replace previous)."""
        email = email.strip().lower()
        if not email or "@" not in email:
            return False
        # Delete any existing OTP for this email
        db.query(OtpCode).filter(OtpCode.email == email).delete()
        db.commit()
        # Generate 6-digit OTP
        otp = "".join(
            str(secrets.randbelow(10)) for _ in range(settings.otp_length)
        )
        otp_hash = hash_password(otp)
        expires_at = datetime.now(timezone.utc) + timedelta(minutes=settings.otp_expire_minutes)
        row = OtpCode(
            email=email,
            otp_hash=otp_hash,
            expires_at=expires_at,
        )
        db.add(row)
        db.commit()
        await EmailService.send_otp_email(to=email, code=otp)
        return True

    @staticmethod
    async def send_otp_for_signup(
        email: str, name: str, employee_id: str, db
    ) -> bool:
        """Generate OTP for signup, store hash and name/employee_id in OtpCode, send email."""
        email = email.strip().lower()
        if not email or "@" not in email or not name.strip() or not employee_id.strip():
            return False
        db.query(OtpCode).filter(OtpCode.email == email).delete()
        db.commit()
        code_plain = generate_otp(length=settings.otp_length)
        otp_hash = hash_password(code_plain)
        expires_at = datetime.now(timezone.utc) + timedelta(minutes=settings.otp_expire_minutes)
        row = OtpCode(
            email=email,
            otp_hash=otp_hash,
            expires_at=expires_at,
            name=name.strip(),
            employee_id=employee_id.strip(),
        )
        db.add(row)
        db.commit()
        await EmailService.send_otp_email(to=email, code=code_plain)
        return True

    @staticmethod
    async def verify_otp_for_signup(email: str, code: str, db) -> Optional[TokenResponse]:
        """Verify signup OTP; if valid, create user with name/employee_id from OtpCode, return JWT."""
        email = email.strip().lower()
        row = db.query(OtpCode).filter(OtpCode.email == email).first()
        if not row:
            return None
        now_utc = datetime.now(timezone.utc)
        exp = row.expires_at
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if now_utc > exp:
            db.delete(row)
            db.commit()
            return None
        if not verify_password(code, row.otp_hash):
            return None
        name = row.name if row.name else None
        emp_id = row.employee_id if row.employee_id else None
        db.delete(row)
        db.commit()
        user = await UserService.get_or_create_employee_by_email(
            email=email, name=name, employee_id=emp_id, db=db
        )
        return await AuthService.create_access_token(user)

    @staticmethod
    async def verify_otp(email: str, code: str, db) -> Optional[TokenResponse]:
        """Verify OTP; if valid, delete row, get or create user, return JWT."""
        email = email.strip().lower()
        row = db.query(OtpCode).filter(OtpCode.email == email).first()
        if not row:
            return None
        now_utc = datetime.now(timezone.utc)
        exp = row.expires_at
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if now_utc > exp:
            db.delete(row)
            db.commit()
            return None
        if not verify_password(code, row.otp_hash):
            return None
        db.delete(row)
        db.commit()
        user = await UserService.get_or_create_employee_by_email(
            email=email, name=None, employee_id=None, db=db
        )
        return await AuthService.create_access_token(user)
