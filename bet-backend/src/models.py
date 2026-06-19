"""Global database models."""
# Import all models here for Alembic migration tracking
from src.users.models import User, Driver, OtpCode
from src.cabs.models import Cab, TimeSlot, CabSlot, SystemConfig
from src.bookings.models import Booking
from src.notifications.models import Notification

__all__ = [
    "User",
    "Driver",
    "OtpCode",
    "Cab",
    "TimeSlot",
    "CabSlot",
    "SystemConfig",
    "Booking",
    "Notification",
]
