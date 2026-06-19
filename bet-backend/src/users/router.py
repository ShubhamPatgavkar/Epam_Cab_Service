"""User API routes: register, login, profile, and employee booking actions."""
from datetime import datetime, time as dt_time
from typing import Literal, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from src.auth.dependencies import get_current_user
from src.users.dependencies import generate_ticket_number
from src.auth.schemas import (
    TokenResponse,
    UserInfo,
    SendOtpRequest,
    VerifyOtpRequest,
)
from src.auth.service import AuthService
from src.users.service import UserService
from src.users.models import User
from src.notifications.models import Notification, NotificationResponse
from src.bookings.models import (
    BookingCreate,
    BookingResponse,
    BookingWithDetailsResponse,
    CancelBookingRequest,
    AvailableSlotResponse,
)
from src.bookings.service import BookingService
from src.cabs.service import CabService
from src.cabs.models import Cab, CabSlot, TimeSlot, TimeSlotResponse
from src.database import get_db
from src.config import settings

router = APIRouter(prefix="/user", tags=["user"])


class BookingSettingsRead(BaseModel):
    """Booking settings for display (minutes)."""
    booking_window_open_minutes: int
    booking_window_close_minutes: int
    cancellation_minutes: int
    booking_expiration_minutes: int
    email_notification_minutes: int


class NotificationMarkReadRequest(BaseModel):
    notification_ids: Optional[list[int]] = None


class DevLoginRequest(BaseModel):
    """[DEV ONLY] Email + optional role to get JWT for that actor (employee, admin, supervisor)."""
    email: str
    role: Optional[Literal["employee", "admin", "supervisor"]] = "employee"


@router.get("/booking-settings", response_model=BookingSettingsRead)
async def get_booking_settings(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get booking settings (policy text for employees)."""
    raw = await CabService.get_booking_settings(db)
    return BookingSettingsRead(
        booking_window_open_minutes=int(raw.get("booking_window_open_minutes", 840)),
        booking_window_close_minutes=int(raw.get("booking_window_close_minutes", 30)),
        cancellation_minutes=int(raw.get("cancellation_minutes", 20)),
        booking_expiration_minutes=int(raw.get("booking_expiration_minutes", 15)),
        email_notification_minutes=int(raw.get("email_notification_minutes", 5)),
    )


@router.get("/notifications", response_model=list[NotificationResponse])
async def list_notifications(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List notifications for current user."""
    notifications = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(50)
        .all()
    )
    return [NotificationResponse.model_validate(n) for n in notifications]


@router.post("/notifications/mark-read")
async def mark_notifications_read(
    data: NotificationMarkReadRequest,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Mark notifications as read (all or selected)."""
    q = db.query(Notification).filter(Notification.user_id == current_user.id)
    if data.notification_ids:
        q = q.filter(Notification.id.in_(data.notification_ids))
    q.update({Notification.is_read: True}, synchronize_session=False)
    db.commit()
    return {"message": "Notifications marked as read"}


@router.post("/send-otp")
async def send_otp(data: SendOtpRequest, db=Depends(get_db)):
    """Request OTP for passwordless login. Sends a one-time code to the given email."""
    ok = await AuthService.send_otp(data.email, db)
    if not ok:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid email or failed to send OTP",
        )
    return {"message": "OTP sent"}


@router.post("/verify-otp", response_model=TokenResponse)
async def verify_otp(data: VerifyOtpRequest, db=Depends(get_db)):
    """Verify OTP and return JWT. Creates user if not exists (passwordless registration)."""
    token = await AuthService.verify_otp(data.email, data.code, db)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired OTP",
        )
    return token


@router.post("/dev-login", response_model=TokenResponse)
async def dev_login(data: DevLoginRequest, db=Depends(get_db)):
    """[DEV ONLY] Login with email (and optional role) without OTP. Only when DEV_OTP_BYPASS=true. Use role to test as employee, admin, or supervisor. Disable in production."""
    if not getattr(settings, "dev_otp_bypass", False):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    email = data.email.strip().lower()
    if not email or "@" not in email:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid email")
    role = data.role or "employee"
    user = await UserService.get_or_create_employee_by_email(
        email=email, name=None, employee_id=None, db=db
    )
    if role in ("admin", "supervisor"):
        user = await UserService.update_employee_role(user.id, role, db) or user
    return await AuthService.create_access_token(user)


@router.post("/logout")
async def logout(current_user: User = Depends(get_current_user)):
    """Logout (client should discard token)."""
    return {"message": "Logged out successfully"}


@router.get("/profile", response_model=UserInfo)
async def profile(current_user: User = Depends(get_current_user)):
    """Get current user profile."""
    return current_user


@router.get("/check-email")
async def check_email(
    email: str,
    db=Depends(get_db),
):
    """Check if a user exists for the given email (for frontend login vs register)."""
    user = await UserService.get_employee_by_email(email.strip().lower(), db)
    return {"exists": user is not None}


@router.get("/timeslots", response_model=list[TimeSlotResponse])
async def list_timeslots(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all active time slots for booking UI."""
    time_slots = db.query(TimeSlot).filter(TimeSlot.is_active == True).all()
    return [TimeSlotResponse.model_validate(ts) for ts in time_slots]


@router.get("/available-slots", response_model=list[AvailableSlotResponse])
async def available_slots(
    slot_date: str,
    direction: str,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get available slots for a date and direction (metro_to_office or office_to_metro)."""
    config = await CabService.get_system_config(db)
    slots = await BookingService.get_available_slots(slot_date, direction, config, db)
    result = []
    for s in slots:
        st = s.get("slot_time")
        slot_time_str = str(st) if st is not None else ""
        if hasattr(st, "isoformat"):
            slot_time_str = st.isoformat()
        result.append(
            AvailableSlotResponse(
                time_slot_id=s["time_slot_id"],
                slot_time=slot_time_str,
                direction=s["direction"],
                available_cabs=s["available_cabs"],
                can_book=s["can_book"],
            )
        )
    return result


@router.get("/current_booking", response_model=list[BookingWithDetailsResponse])
async def current_booking(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get current user's active bookings with slot/cab details for frontend."""
    bookings = await BookingService.get_employee_bookings(current_user.id, db)
    result = []
    for b in bookings:
        cab_slot = db.query(CabSlot).filter(CabSlot.id == b.cab_slot_id).first()
        time_slot = db.query(TimeSlot).filter(TimeSlot.id == cab_slot.time_slot_id).first() if cab_slot else None
        cab = db.query(Cab).filter(Cab.id == cab_slot.cab_id).first() if cab_slot else None
        slot_date = str(cab_slot.slot_date) if cab_slot and cab_slot.slot_date else None
        slot_time_val = (cab_slot.slot_time or (time_slot.slot_time if time_slot else None)) if cab_slot else None
        slot_time = str(slot_time_val) if slot_time_val is not None else None
        direction = time_slot.direction if time_slot else None
        cab_number = cab.cab_number if cab else None
        time_slot_id = cab_slot.time_slot_id if cab_slot else None
        ticket_number = generate_ticket_number(
            direction=direction,
            slot_date=slot_date,
            slot_time=slot_time,
            cab_number=cab_number,
            employee_id=current_user.id,
        )
        print(f"ticket_number: {ticket_number} for booking: {b.id}")    
        result.append(
            BookingWithDetailsResponse(
                id=b.id,
                employee_id=b.employee_id,
                cab_slot_id=b.cab_slot_id,
                status=b.status,
                booked_at=b.booked_at,
                cancelled_at=b.cancelled_at,
                slot_date=slot_date,
                slot_time=slot_time,
                direction=direction,
                cab_number=cab_number,
                time_slot_id=time_slot_id,
                ticket_number=ticket_number,
            )
        )
    return result


@router.post("/make_booking", response_model=BookingResponse)
async def make_booking(
    data: BookingCreate,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create a booking for a timeslot."""
    config = await CabService.get_system_config(db)
    has_conflict = await BookingService.check_existing_booking(
        current_user.id, data.slot_date, data.direction, db
    )
    if has_conflict:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You already have a booking for this day and direction",
        )
    from src.cabs.models import TimeSlot, Cab

    time_slot = db.query(TimeSlot).filter(TimeSlot.id == data.time_slot_id).first()
    if time_slot:
        from src.core.business_logic import is_booking_window_open

        if not is_booking_window_open(
            str(time_slot.slot_time),
            data.direction,
            config,
            slot_date=data.slot_date,
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Booking window is not open for this time slot",
            )
    cab_slot = await BookingService.assign_cab_to_booking(
        data.time_slot_id, data.slot_date, db
    )
    if not cab_slot:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No available cabs for this time slot",
        )
    booking = await BookingService.create_booking(
        current_user.id, cab_slot.id, db
    )
    cab_slot.current_capacity += 1
    db.commit()
    from src.email.service import EmailService

    cab = db.query(Cab).filter(Cab.id == cab_slot.cab_id).first()
    ts = db.query(TimeSlot).filter(TimeSlot.id == cab_slot.time_slot_id).first()
    # Send booking details email only within the configured notification window
    email_window = int(config.get("email_notification_minutes", 5))
    if email_window > 0 and ts and data.slot_date:
        try:
            slot_dt = datetime.combine(
                datetime.strptime(data.slot_date, "%Y-%m-%d").date(),
                ts.slot_time,
            )
            minutes_until = (slot_dt - datetime.now()).total_seconds() / 60
        except Exception:
            minutes_until = None
        if minutes_until is not None and 0 <= minutes_until <= email_window:
            await EmailService.send_booking_confirmation_email(
                employee_email=current_user.email,
                employee_name=current_user.name,
                booking_details={
                    "slot_date": data.slot_date,
                    "slot_time": str(ts.slot_time) if ts else "N/A",
                    "direction": data.direction.replace("_", " ").title(),
                    "cab_number": cab.cab_number if cab else "N/A",
                    "cab_type": cab.cab_type if cab else "N/A",
                },
            )
    return booking


@router.post("/cancel_booking")
async def cancel_booking(
    data: CancelBookingRequest,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Cancel a booking by id."""
    booking = await BookingService.get_booking_by_id(data.booking_id, db)
    if not booking:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found",
        )
    if booking.employee_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only cancel your own bookings",
        )
    config = await CabService.get_system_config(db)
    from src.cabs.models import CabSlot, TimeSlot

    cab_slot = db.query(CabSlot).filter(CabSlot.id == booking.cab_slot_id).first()
    if cab_slot:
        time_slot = db.query(TimeSlot).filter(
            TimeSlot.id == cab_slot.time_slot_id
        ).first()
        if time_slot and cab_slot.slot_date:
            slot_time = cab_slot.slot_time or time_slot.slot_time
            if isinstance(slot_time, str):
                parts = slot_time.split(":")
                slot_time = dt_time(
                    int(parts[0]),
                    int(parts[1]),
                    int(parts[2]) if len(parts) > 2 else 0,
                )
            slot_datetime = datetime.combine(cab_slot.slot_date, slot_time)
            from src.core.business_logic import can_cancel_booking

            if not can_cancel_booking(slot_datetime, config):
                mins = int(config.get("cancellation_minutes", 30))
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Cancellation not allowed. Must cancel at least {mins} minutes before the slot.",
                )
    success = await BookingService.cancel_booking(data.booking_id, db)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to cancel booking",
        )
    from src.email.service import EmailService

    if cab_slot:
        await EmailService.send_cancellation_email(
            employee_email=current_user.email,
            employee_name=current_user.name,
            booking_details={
                "slot_date": str(cab_slot.slot_date),
                "slot_time": str(cab_slot.slot_time) if cab_slot.slot_time else "N/A",
            },
            reason="Cancelled by user",
        )
    return {"message": "Booking cancelled successfully"}
