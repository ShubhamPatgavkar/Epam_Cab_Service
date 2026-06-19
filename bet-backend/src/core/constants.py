"""Core application utilities and constants."""

# Booking settings (stored in system_config; minutes)
DEFAULT_BOOKING_WINDOW_OPEN_MINUTES = 840   # 14 hours before slot
DEFAULT_BOOKING_WINDOW_CLOSE_MINUTES = 30  # 30 minutes before slot
DEFAULT_CANCELLATION_MINUTES = 20           # cancellation blocked within N min of slot
DEFAULT_BOOKING_EXPIRATION_MINUTES = 15    # tickets hidden N min after departure
DEFAULT_EMAIL_NOTIFICATION_MINUTES = 5    # pre-departure email notice lead time

# Legacy / notification
DEFAULT_BOOKING_WINDOW_HOURS = 14
DEFAULT_NOTIFICATION_MINUTES = 10

# Directions
DIRECTION_METRO_TO_OFFICE = "metro_to_office"
DIRECTION_OFFICE_TO_METRO = "office_to_metro"

# Booking status
BOOKING_STATUS_CONFIRMED = "confirmed"
BOOKING_STATUS_CANCELLED = "cancelled"
BOOKING_STATUS_COMPLETED = "completed"

# Cab slot status
CAB_SLOT_STATUS_ACTIVE = "active"
CAB_SLOT_STATUS_CANCELLED = "cancelled"

# User roles
ROLE_EMPLOYEE = "employee"
ROLE_ADMIN = "admin"
ROLE_SUPERVISOR = "supervisor"

# Cab capacity types
CAB_CAPACITY_4_SEATER = 4
CAB_CAPACITY_7_SEATER = 7

# Time slot defaults (in HH:MM:SS format)
MORNING_SLOTS = [
    "08:00:00", "08:30:00", "09:00:00", "09:30:00",
    "10:00:00", "10:30:00", "11:00:00", "11:30:00", "12:00:00"
]

EVENING_SLOTS = [
    "16:00:00", "16:30:00", "17:00:00", "17:30:00",
    "18:00:00", "18:30:00", "19:00:00", "19:30:00"
]

# Default cabs 
# TODO: get the cabs from manually from the database from the real world
DEFAULT_CABS = [
    {"number": "CAB-001", "capacity": 7, "type": "7-seater"},
    {"number": "CAB-002", "capacity": 7, "type": "7-seater"},
    {"number": "CAB-003", "capacity": 7, "type": "7-seater"},
    {"number": "CAB-004", "capacity": 7, "type": "7-seater"},
    {"number": "CAB-005", "capacity": 4, "type": "4-seater"},
    {"number": "CAB-006", "capacity": 4, "type": "4-seater"},
    {"number": "CAB-007", "capacity": 4, "type": "4-seater"},
]
