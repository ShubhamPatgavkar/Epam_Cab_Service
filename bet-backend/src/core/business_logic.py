"""Core business logic for MVP features."""
from datetime import datetime, timedelta
from typing import Optional


def is_booking_window_open(
    slot_time,
    direction: str,
    config: dict,
    slot_date: Optional[str] = None,
) -> bool:
    """
    Check if booking window is open for a given time slot.
    Window opens N minutes before slot and closes M minutes before slot.
    """
    from src.core.constants import (
        DEFAULT_BOOKING_WINDOW_OPEN_MINUTES,
        DEFAULT_BOOKING_WINDOW_CLOSE_MINUTES,
    )
    raw_open = config.get("booking_window_open_minutes", DEFAULT_BOOKING_WINDOW_OPEN_MINUTES)
    raw_close = config.get("booking_window_close_minutes", DEFAULT_BOOKING_WINDOW_CLOSE_MINUTES)
    open_minutes = int(raw_open) if raw_open is not None else DEFAULT_BOOKING_WINDOW_OPEN_MINUTES
    close_minutes = int(raw_close) if raw_close is not None else DEFAULT_BOOKING_WINDOW_CLOSE_MINUTES

    current_time = datetime.now()
    slot_datetime = _parse_slot_time_on_date(slot_time, slot_date)

    window_open_time = slot_datetime - timedelta(minutes=open_minutes)
    window_close_time = slot_datetime - timedelta(minutes=close_minutes)

    return window_open_time <= current_time < window_close_time


def _parse_slot_time_today(slot_time) -> datetime:
    """Parse slot time string or time object to today's datetime."""
    return _parse_slot_time_on_date(slot_time, None)


def _parse_slot_time_on_date(slot_time, slot_date: Optional[str]) -> datetime:
    """Parse slot time to a datetime on the given date (defaults to today)."""
    if hasattr(slot_time, "hour"):
        hour = int(slot_time.hour)
        minute = int(slot_time.minute)
        second = int(getattr(slot_time, "second", 0))
    else:
        parts = str(slot_time).strip().split(":")
        hour = int(parts[0]) if len(parts) > 0 and parts[0] else 0
        minute = int(parts[1]) if len(parts) > 1 and parts[1] else 0
        second = int(parts[2]) if len(parts) > 2 and parts[2] else 0
    if slot_date:
        base_date = datetime.strptime(slot_date, "%Y-%m-%d")
    else:
        base_date = datetime.now()
    return base_date.replace(hour=hour, minute=minute, second=second, microsecond=0)


def can_cancel_booking(
    slot_datetime: datetime,
    config: dict
) -> bool:
    """
    Check if a booking can be cancelled.
    Cancellation allowed if more than Z minutes remain before slot.
    """
    from src.core.constants import DEFAULT_CANCELLATION_MINUTES
    raw = config.get("cancellation_minutes", DEFAULT_CANCELLATION_MINUTES)
    cancellation_minutes = int(raw) if raw is not None else DEFAULT_CANCELLATION_MINUTES
    current_time = datetime.now()
    minutes_until_slot = (slot_datetime - current_time).total_seconds() / 60
    return minutes_until_slot > cancellation_minutes


def get_booking_window_open_time(
    slot_time: str,
    config: dict
) -> datetime:
    """Get the time when booking window opens."""
    from src.core.constants import DEFAULT_BOOKING_WINDOW_OPEN_MINUTES
    raw = config.get("booking_window_open_minutes", DEFAULT_BOOKING_WINDOW_OPEN_MINUTES)
    open_minutes = int(raw) if raw is not None else DEFAULT_BOOKING_WINDOW_OPEN_MINUTES
    slot_dt = _parse_slot_time_today(slot_time)
    return slot_dt - timedelta(minutes=open_minutes)


def get_booking_window_close_time(slot_time: str, config: dict) -> datetime:
    """Get the time when booking window closes (slot - close_minutes)."""
    from src.core.constants import DEFAULT_BOOKING_WINDOW_CLOSE_MINUTES
    raw = config.get("booking_window_close_minutes", DEFAULT_BOOKING_WINDOW_CLOSE_MINUTES)
    close_minutes = int(raw) if raw is not None else DEFAULT_BOOKING_WINDOW_CLOSE_MINUTES
    slot_dt = _parse_slot_time_today(slot_time)
    return slot_dt - timedelta(minutes=close_minutes)
