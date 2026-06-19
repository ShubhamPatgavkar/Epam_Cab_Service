"""Bookings service - core booking logic."""
import csv
import os
from datetime import datetime, timezone
from typing import List, Optional
from src.bookings.models import Booking
from src.cabs.models import CabSlot, TimeSlot, Cab
from src.users.models import User
from src.config import settings
from src.core.constants import (
    BOOKING_STATUS_CONFIRMED,
    BOOKING_STATUS_CANCELLED,
)
from src.core.business_logic import is_booking_window_open


def _booking_to_csv_row(b: Booking, db) -> dict:
    """Build a single CSV row dict from a Booking and its related CabSlot, Cab, User."""
    cab_slot = db.query(CabSlot).filter(CabSlot.id == b.cab_slot_id).first()
    cab = db.query(Cab).filter(Cab.id == cab_slot.cab_id).first() if cab_slot else None
    user = db.query(User).filter(User.id == b.employee_id).first()
    return {
        "id": b.id,
        "employee_id": b.employee_id,
        "cab_slot_id": b.cab_slot_id,
        "status": b.status,
        "booked_at": b.booked_at.isoformat() if b.booked_at else "",
        "cancelled_at": b.cancelled_at.isoformat() if b.cancelled_at else "",
        "created_at": b.created_at.isoformat() if b.created_at else "",
        "slot_date": str(cab_slot.slot_date) if cab_slot and cab_slot.slot_date else "",
        "cab_number": cab.cab_number if cab else "",
        "user_email": user.email if user else "",
    }


class BookingService:
    """Booking service for cab slot management."""

    @staticmethod
    async def check_existing_booking(
        employee_id: int,
        slot_date: str,
        direction: str,
        db
    ) -> bool:
        """
        Check if employee already has a booking for the same day and direction.
        Returns True if booking exists (conflict).
        """
        existing_booking = db.query(Booking).join(
            CabSlot, Booking.cab_slot_id == CabSlot.id
        ).join(
            TimeSlot, CabSlot.time_slot_id == TimeSlot.id
        ).filter(
            Booking.employee_id == employee_id,
            Booking.status == BOOKING_STATUS_CONFIRMED,
            CabSlot.slot_date == slot_date,
            TimeSlot.direction == direction
        ).first()

        return existing_booking is not None

    @staticmethod
    async def get_available_slots(
        slot_date: str,
        direction: str,
        config: dict,
        db
    ) -> List[dict]:
        """
        Get available slots for a given date and direction.
        Returns slots that are within booking window and have available capacity.
        """
        time_slots = db.query(TimeSlot).filter(
            TimeSlot.direction == direction
        ).all()

        available_slots = []

        for time_slot in time_slots:
            # Check if booking window is open
            if not is_booking_window_open(
                time_slot.slot_time,
                direction,
                config,
                slot_date=slot_date,
            ):
                continue

            # Get cab slots for this date and time
            cab_slots = db.query(CabSlot).filter(
                CabSlot.time_slot_id == time_slot.id,
                CabSlot.slot_date == slot_date,
                CabSlot.status == "active",
                CabSlot.locked_for_client == None,  # noqa: E711
            ).all()

            # Count available capacity
            available_capacity = sum(
                max(0, cs.max_capacity - cs.current_capacity)
                for cs in cab_slots
            )

            if available_capacity > 0:
                available_slots.append({
                    "time_slot_id": time_slot.id,
                    "slot_time": time_slot.slot_time,
                    "direction": direction,
                    "available_cabs": available_capacity,
                    "can_book": True
                })

        return available_slots

    @staticmethod
    async def assign_cab_to_booking(
        time_slot_id: int,
        slot_date: str,
        db
    ) -> Optional[CabSlot]:
        """
        Assign a cab to a booking using first-come-first-served logic.
        Returns the assigned cab slot, or None if no capacity.
        Creates cab slots if they don't exist for the date.
        """
        from datetime import datetime
        from src.cabs.models import TimeSlot
        
        # Get all cab slots for this time slot and date, sorted by current capacity
        cab_slots = db.query(CabSlot).filter(
            CabSlot.time_slot_id == time_slot_id,
            CabSlot.slot_date == slot_date,
            CabSlot.status == "active",
            CabSlot.locked_for_client == None,  # noqa: E711
        ).order_by(CabSlot.current_capacity.asc()).all()

        # Find first cab with available space
        for cab_slot in cab_slots:
            if cab_slot.current_capacity < cab_slot.max_capacity:
                return cab_slot

        # If no available cab slots, create new ones from available cabs
        time_slot = db.query(TimeSlot).filter(TimeSlot.id == time_slot_id).first()
        if not time_slot:
            return None
        
        # Get all active cabs
        cabs = db.query(Cab).filter(Cab.is_active).all()
        
        # Create cab slots for available cabs
        for cab in cabs:
            # Check if cab slot already exists
            existing = db.query(CabSlot).filter(
                CabSlot.cab_id == cab.id,
                CabSlot.time_slot_id == time_slot_id,
                CabSlot.slot_date == slot_date
            ).first()
            
            if not existing:
                slot_date_obj = datetime.strptime(slot_date, "%Y-%m-%d").date()
                new_cab_slot = CabSlot(
                    cab_id=cab.id,
                    time_slot_id=time_slot_id,
                    slot_date=slot_date_obj,
                    slot_time=time_slot.slot_time,
                    max_capacity=cab.capacity,
                    current_capacity=0,
                    status="active"
                )
                db.add(new_cab_slot)
                db.commit()
                db.refresh(new_cab_slot)
                return new_cab_slot

        return None

    @staticmethod
    async def create_booking(
        employee_id: int,
        cab_slot_id: int,
        db
    ) -> Booking:
        """Create a booking."""
        booking = Booking(
            employee_id=employee_id,
            cab_slot_id=cab_slot_id,
            status=BOOKING_STATUS_CONFIRMED
        )
        db.add(booking)
        db.commit()
        db.refresh(booking)
        return booking

    @staticmethod
    async def get_employee_bookings(
        employee_id: int,
        db
    ) -> List[Booking]:
        """Get all active/cancelled bookings for an employee."""
        return db.query(Booking).filter(
            Booking.employee_id == employee_id,
            Booking.status.in_([BOOKING_STATUS_CONFIRMED, BOOKING_STATUS_CANCELLED])
        ).all()

    @staticmethod
    async def reassign_or_cancel_bookings_for_cab_slots(
        cab_slot_ids: List[int],
        db,
        reason: str,
    ) -> int:
        """Reassign bookings to available cabs; cancel if none and notify in-app."""
        if not cab_slot_ids:
            return 0

        from src.cabs.models import CabSlot, TimeSlot, Cab
        from src.notifications.models import Notification

        bookings = db.query(Booking).filter(
            Booking.cab_slot_id.in_(cab_slot_ids),
            Booking.status == BOOKING_STATUS_CONFIRMED,
        ).all()
        if not bookings:
            return 0

        cab_slots = db.query(CabSlot).filter(CabSlot.id.in_(cab_slot_ids)).all()
        cab_slot_map = {cs.id: cs for cs in cab_slots}
        time_slot_ids = {cs.time_slot_id for cs in cab_slots}
        time_slots = db.query(TimeSlot).filter(TimeSlot.id.in_(time_slot_ids)).all()
        time_slot_map = {ts.id: ts for ts in time_slots}
        user_ids = {b.employee_id for b in bookings}
        users = db.query(User).filter(User.id.in_(user_ids)).all()
        user_map = {u.id: u for u in users}

        affected = 0
        cancelled_at = datetime.now(timezone.utc)

        for booking in bookings:
            old_slot = cab_slot_map.get(booking.cab_slot_id)
            user = user_map.get(booking.employee_id)
            if not old_slot or not user:
                continue

            alternatives = (
                db.query(CabSlot)
                .join(Cab, CabSlot.cab_id == Cab.id)
                .filter(
                    CabSlot.time_slot_id == old_slot.time_slot_id,
                    CabSlot.slot_date == old_slot.slot_date,
                    CabSlot.status == "active",
                    Cab.is_active,
                    ~CabSlot.id.in_(cab_slot_ids),
                )
                .order_by(CabSlot.current_capacity.asc())
                .all()
            )
            target_slot = next(
                (s for s in alternatives if s.current_capacity < s.max_capacity),
                None,
            )

            time_slot = time_slot_map.get(old_slot.time_slot_id)
            slot_time_val = old_slot.slot_time or (time_slot.slot_time if time_slot else None)
            slot_date_val = old_slot.slot_date

            if target_slot:
                booking.cab_slot_id = target_slot.id
                target_slot.current_capacity += 1
                old_slot.current_capacity = max(0, old_slot.current_capacity - 1)
                cab = db.query(Cab).filter(Cab.id == target_slot.cab_id).first()
                db.add(
                    Notification(
                        user_id=user.id,
                        booking_id=booking.id,
                        title="Booking Reassigned",
                        message=(
                            f"Your booking for {slot_date_val} at {slot_time_val} was reassigned "
                            f"to cab {cab.cab_number if cab else 'N/A'}."
                        ),
                    )
                )
            else:
                booking.status = BOOKING_STATUS_CANCELLED
                booking.cancelled_at = cancelled_at
                old_slot.current_capacity = max(0, old_slot.current_capacity - 1)
                db.add(
                    Notification(
                        user_id=user.id,
                        booking_id=booking.id,
                        title="Booking Cancelled",
                        message=(
                            f"Your booking for {slot_date_val} at {slot_time_val} was cancelled. "
                            f"{reason}"
                        ),
                    )
                )
            affected += 1

        db.commit()
        return affected

    @staticmethod
    async def get_booking_by_id(
        booking_id: int,
        db
    ) -> Optional[Booking]:
        """Get booking by ID."""
        return db.query(Booking).filter(
            Booking.id == booking_id
        ).first()

    @staticmethod
    async def cancel_booking(
        booking_id: int,
        db
    ) -> bool:
        """Cancel a booking."""
        booking = db.query(Booking).filter(
            Booking.id == booking_id
        ).first()

        if not booking:
            return False

        booking.status = BOOKING_STATUS_CANCELLED
        booking.cancelled_at = datetime.now(timezone.utc)
        
        # Update cab slot capacity
        cab_slot = db.query(CabSlot).filter(
            CabSlot.id == booking.cab_slot_id
        ).first()
        if cab_slot:
            cab_slot.current_capacity = max(0, cab_slot.current_capacity - 1)
        
        db.commit()
        return True

    @staticmethod
    async def get_all_bookings(
        db,
        skip: int = 0,
        limit: int = 100
    ) -> List[Booking]:
        """Get all bookings (for admin)."""
        return db.query(Booking).offset(skip).limit(limit).all()

    @staticmethod
    def flush_and_export_csv(db) -> str:
        """
        Export all bookings to CSV under BACKUP_DIR as flush_YYYYMMDD_HHMMSS.csv,
        then delete all booking rows. Returns the absolute path of the saved file.
        """
        from pathlib import Path
        
        ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
        backup_dir = Path(settings.backup_dir).resolve()
        backup_dir.mkdir(parents=True, exist_ok=True)
        path = backup_dir / f"flush_{ts}.csv"

        # Load all bookings
        rows = db.query(Booking).all()

        try:
            # Export CSV
            with path.open("w", newline="", encoding="utf-8") as f:
                w = csv.DictWriter(f, fieldnames=[
                    "id", "employee_id", "cab_slot_id", "status",
                    "booked_at", "cancelled_at", "created_at",
                    "slot_date", "cab_number", "user_email",
                ])
                w.writeheader()
                for b in rows:
                    w.writerow(_booking_to_csv_row(b, db))

            # Delete after successful export
            db.query(Booking).delete()
            db.commit()

        except Exception as e:
            db.rollback()
            raise e

        return str(path)

    @staticmethod
    async def get_bookings_for_date_range(
        start_date: str,
        db,
        end_date: Optional[str] = None
    ) -> List[Booking]:
        """Get bookings for a date range (for supervisor).
        If end_date is not provided, returns bookings for start_date only (single day).
        """
        from src.cabs.models import CabSlot
        
        # If end_date not provided, use start_date (single day query)
        if end_date is None:
            end_date = start_date
        
        return db.query(Booking).join(
            CabSlot, Booking.cab_slot_id == CabSlot.id
        ).filter(
            CabSlot.slot_date >= start_date,
            CabSlot.slot_date <= end_date
        ).all()

    @staticmethod
    async def add_user_to_cab(
        cab_slot_id: int,
        employee_id: int,
        db
    ) -> Optional[Booking]:
        """Add user to cab (supervisor override)."""
        from src.users.models import User
        from src.email.service import EmailService
        
        # Check if user already has booking
        existing = db.query(Booking).filter(
            Booking.employee_id == employee_id,
            Booking.cab_slot_id == cab_slot_id,
            Booking.status == "confirmed"
        ).first()
        
        # early return 
        if existing:
            return None
        
        # Check capacity
        cab_slot = db.query(CabSlot).filter(CabSlot.id == cab_slot_id).first()
        if not cab_slot or cab_slot.current_capacity >= cab_slot.max_capacity:
            return None
        
        # Create booking
        booking = Booking(
            employee_id=employee_id,
            cab_slot_id=cab_slot_id,
            status=BOOKING_STATUS_CONFIRMED
        )
        db.add(booking)
        
        # Update capacity
        cab_slot.current_capacity += 1
        db.commit()
        db.refresh(booking)
        
        # Send confirmation email
        employee = db.query(User).filter(User.id == employee_id).first()
        if employee and cab_slot:
            from src.cabs.models import Cab, TimeSlot
            cab = db.query(Cab).filter(Cab.id == cab_slot.cab_id).first()
            time_slot = db.query(TimeSlot).filter(TimeSlot.id == cab_slot.time_slot_id).first()
            
            await EmailService.send_booking_confirmation_email(
                employee_email=employee.email,
                employee_name=employee.name,
                booking_details={
                    "slot_date": str(cab_slot.slot_date),
                    "slot_time": str(cab_slot.slot_time) if cab_slot.slot_time else str(time_slot.slot_time),
                    "direction": time_slot.direction if time_slot else "N/A",
                    "cab_number": cab.cab_number if cab else "N/A",
                    "cab_type": cab.cab_type if cab else "N/A"
                }
            )
        
        return booking

    @staticmethod
    async def book_cab_for_client(
        cab_slot_id: int,
        client_name: str,
        db,
    ) -> Optional[CabSlot]:
        """Lock a specific cab slot for a priority client."""
        target = db.query(CabSlot).filter(
            CabSlot.id == cab_slot_id,
            CabSlot.status == "active",
            CabSlot.locked_for_client == None,  # noqa: E711
        ).first()
        if not target:
            return None

        if target.current_capacity > 0:
            await BookingService.reassign_or_cancel_bookings_for_cab_slots(
                [target.id],
                db,
                reason=f"Cab reserved for priority client: {client_name}.",
            )

        target.locked_for_client = client_name
        target.current_capacity = 0
        db.commit()
        db.refresh(target)
        return target

    @staticmethod
    async def remove_user_from_cab(
        booking_id: int,
        db
    ) -> bool:
        """Remove user from cab (supervisor override)."""
        from src.users.models import User
        from src.email.service import EmailService
        
        booking = db.query(Booking).filter(Booking.id == booking_id).first()
        if not booking:
            return False
        
        # Get details before cancellation
        cab_slot = db.query(CabSlot).filter(CabSlot.id == booking.cab_slot_id).first()
        employee = db.query(User).filter(User.id == booking.employee_id).first()
        
        # Cancel booking
        booking.status = BOOKING_STATUS_CANCELLED
        booking.cancelled_at = datetime.now(timezone.utc)
        
        # Update capacity
        if cab_slot:
            cab_slot.current_capacity = max(0, cab_slot.current_capacity - 1)
        
        db.commit()
        
        # Send cancellation email
        if employee and cab_slot:
            await EmailService.send_cancellation_email(
                employee_email=employee.email,
                employee_name=employee.name,
                booking_details={
                    "slot_date": str(cab_slot.slot_date),
                    "slot_time": str(cab_slot.slot_time) if cab_slot.slot_time else "N/A"
                },
                reason="Removed by supervisor"
            )
        
        return True
