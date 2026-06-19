"""Cabs service."""
from datetime import datetime, timezone
from typing import List, Optional
from src.cabs.models import Cab, TimeSlot, CabSlot, SystemConfig
from src.users.models import User
from src.bookings.models import Booking
from src.email.service import EmailService


class InactiveCabAssignmentError(Exception):
    """Raised when assigning or reactivating a slot for a cab that is not active."""


class CabService:
    """Cab management service."""

    @staticmethod
    async def get_cab_slots_for_date_range(
        start_date: str,
        end_date: str,
        db
    ) -> List[CabSlot]:
        """Get all cab slots for a date range."""
        return db.query(CabSlot).filter(
            CabSlot.slot_date >= start_date,
            CabSlot.slot_date <= end_date
        ).all()

    @staticmethod
    async def get_all_cabs(db, active_only: bool = True) -> List[Cab]:
        """Get all cabs; active_only=False returns inactive too (for admin)."""
        q = db.query(Cab)
        if active_only:
            q = q.filter(Cab.is_active == True)
        return q.all()

    @staticmethod
    async def get_all_timeslots(db, active_only: bool = True) -> List[TimeSlot]:
        """Get all time slots; active_only=False returns inactive too (for admin)."""
        q = db.query(TimeSlot)
        if active_only:
            q = q.filter(TimeSlot.is_active == True)
        return q.all()

    @staticmethod
    async def get_cab_slots_for_timeslot(
        slot_date: str, time_slot_id: int, db, active_only: bool = True
    ) -> List[CabSlot]:
        """Get cab slots for a given date and time slot. If active_only=False, include cancelled."""
        d = (
            datetime.strptime(slot_date, "%Y-%m-%d").date()
            if isinstance(slot_date, str)
            else slot_date
        )
        q = db.query(CabSlot).filter(
            CabSlot.slot_date == d,
            CabSlot.time_slot_id == time_slot_id,
        )
        if active_only:
            q = q.filter(CabSlot.status == "active")
        return q.all()

    @staticmethod
    async def create_or_assign_cab_slot(
        cab_id: int, driver_id: Optional[int], time_slot_id: int, slot_date: str, db
    ) -> Optional[CabSlot]:
        """Find or create CabSlot for (cab, time_slot, date), set driver, return it. driver_id 0 or None = unassigned."""
        cab = db.query(Cab).filter(Cab.id == cab_id).first()
        time_slot = db.query(TimeSlot).filter(TimeSlot.id == time_slot_id).first()
        if not cab or not time_slot:
            return None
        if not cab.is_active:
            raise InactiveCabAssignmentError()
        driver_val = driver_id if driver_id else None
        d = (
            datetime.strptime(slot_date, "%Y-%m-%d").date()
            if isinstance(slot_date, str)
            else slot_date
        )
        existing = (
            db.query(CabSlot)
            .filter(
                CabSlot.cab_id == cab_id,
                CabSlot.time_slot_id == time_slot_id,
                CabSlot.slot_date == d,
            )
            .first()
        )
        if existing:
            existing.driver_id = driver_val
            existing.status = "active"
            db.commit()
            db.refresh(existing)
            return existing
        new_slot = CabSlot(
            cab_id=cab_id,
            time_slot_id=time_slot_id,
            driver_id=driver_val,
            slot_date=d,
            slot_time=time_slot.slot_time,
            max_capacity=cab.capacity,
            current_capacity=0,
            status="active",
        )
        db.add(new_slot)
        db.flush()  # Execute INSERT so it is sent to DB before commit
        db.commit()
        db.refresh(new_slot)
        return new_slot

    @staticmethod
    async def set_cab_availability(cab_id: int, is_available: bool, db) -> bool:
        """Set Cab.is_active. Returns False if cab not found."""
        cab = db.query(Cab).filter(Cab.id == cab_id).first()
        if not cab:
            return False
        if is_available is False and cab.is_active:
            slot_ids = [s.id for s in db.query(CabSlot).filter(CabSlot.cab_id == cab_id).all()]
            if slot_ids:
                from src.bookings.service import BookingService
                await BookingService.reassign_or_cancel_bookings_for_cab_slots(
                    slot_ids,
                    db,
                    reason="No alternative cab was available after a cab was disabled.",
                )
                db.query(CabSlot).filter(CabSlot.id.in_(slot_ids)).update(
                    {CabSlot.status: "cancelled"},
                    synchronize_session=False,
                )
        cab.is_active = is_available
        db.commit()
        return True

    @staticmethod
    async def create_cab(
        cab_number: str, capacity: int, cab_type: str, db
    ) -> Optional[Cab]:
        """Create a cab. Returns None if cab_number already exists."""
        if db.query(Cab).filter(Cab.cab_number == cab_number).first():
            return None
        cab = Cab(cab_number=cab_number, capacity=capacity, cab_type=cab_type)
        db.add(cab)
        db.commit()
        db.refresh(cab)
        return cab

    @staticmethod
    async def update_cab(
        cab_id: int,
        db,
        cab_number: Optional[str] = None,
        capacity: Optional[int] = None,
        cab_type: Optional[str] = None,
        driver_id: Optional[int] = None,
        is_active: Optional[bool] = None,
    ) -> Optional[Cab]:
        """Update cab fields. Returns None if not found."""
        cab = db.query(Cab).filter(Cab.id == cab_id).first()
        if not cab:
            return None
        if is_active is False and cab.is_active:
            slot_ids = [s.id for s in db.query(CabSlot).filter(CabSlot.cab_id == cab_id).all()]
            if slot_ids:
                from src.bookings.service import BookingService
                await BookingService.reassign_or_cancel_bookings_for_cab_slots(
                    slot_ids,
                    db,
                    reason="No alternative cab was available after a cab was disabled.",
                )
                db.query(CabSlot).filter(CabSlot.id.in_(slot_ids)).update(
                    {CabSlot.status: "cancelled"},
                    synchronize_session=False,
                )
        if cab_number is not None:
            cab.cab_number = cab_number
        if capacity is not None:
            cab.capacity = capacity
        if cab_type is not None:
            cab.cab_type = cab_type
        if driver_id is not None:
            cab.driver_id = driver_id
        if is_active is not None:
            cab.is_active = is_active
        db.commit()
        db.refresh(cab)
        return cab

    @staticmethod
    async def delete_cab(cab_id: int, db) -> bool:
        """Hard-delete cab and its cab_slots/bookings. Returns False if not found."""
        cab = db.query(Cab).filter(Cab.id == cab_id).first()
        if not cab:
            return False
        slot_ids = [s.id for s in db.query(CabSlot).filter(CabSlot.cab_id == cab_id).all()]
        db.query(Booking).filter(Booking.cab_slot_id.in_(slot_ids)).delete(synchronize_session=False)
        db.query(CabSlot).filter(CabSlot.cab_id == cab_id).delete(synchronize_session=False)
        db.delete(cab)
        db.commit()
        return True

    @staticmethod
    async def create_timeslot(
        slot_time: str,
        direction: str,
        db,
        label: Optional[str] = None,
    ) -> Optional[TimeSlot]:
        """Create a time slot. slot_time as 'HH:MM:SS' or 'HH:MM'."""
        if ":" in slot_time and slot_time.count(":") >= 2:
            t = datetime.strptime(slot_time, "%H:%M:%S").time()
        else:
            t = datetime.strptime(slot_time, "%H:%M").time()
        ts = TimeSlot(slot_time=t, direction=direction, label=label)
        db.add(ts)
        db.commit()
        db.refresh(ts)
        return ts

    @staticmethod
    async def update_timeslot(
        timeslot_id: int,
        db,
        slot_time: Optional[str] = None,
        direction: Optional[str] = None,
        is_active: Optional[bool] = None,
        label: Optional[str] = None,
    ) -> Optional[TimeSlot]:
        """Update timeslot. slot_time as 'HH:MM:SS'. Returns None if not found."""
        ts = db.query(TimeSlot).filter(TimeSlot.id == timeslot_id).first()
        if not ts:
            return None
        if slot_time is not None:
            if slot_time.count(":") >= 2:
                ts.slot_time = datetime.strptime(slot_time, "%H:%M:%S").time()
            else:
                ts.slot_time = datetime.strptime(slot_time, "%H:%M").time()
        if direction is not None:
            ts.direction = direction
        if is_active is not None:
            ts.is_active = is_active
        if label is not None:
            ts.label = label
        db.commit()
        db.refresh(ts)
        return ts

    @staticmethod
    async def delete_timeslot(timeslot_id: int, db) -> bool:
        """Hard-delete timeslot from database. Fails if any cab_slot for it has confirmed bookings."""
        ts = db.query(TimeSlot).filter(TimeSlot.id == timeslot_id).first()
        if not ts:
            return False
        cab_slots = db.query(CabSlot).filter(CabSlot.time_slot_id == timeslot_id).all()
        cab_slot_ids = [cs.id for cs in cab_slots]
        if cab_slot_ids:
            has_confirmed = (
                db.query(Booking)
                .filter(
                    Booking.cab_slot_id.in_(cab_slot_ids),
                    Booking.status == "confirmed",
                )
                .first()
                is not None
            )
            if has_confirmed:
                return False
            db.query(Booking).filter(Booking.cab_slot_id.in_(cab_slot_ids)).delete(
                synchronize_session=False
            )
            db.query(CabSlot).filter(CabSlot.time_slot_id == timeslot_id).delete(
                synchronize_session=False
            )
        db.delete(ts)
        db.commit()
        return True

    @staticmethod
    async def assign_driver_to_cab_slot(
        cab_slot_id: int,
        driver_id: int,
        db
    ) -> Optional[CabSlot]:
        """Assign a driver to a cab slot."""
        cab_slot = db.query(CabSlot).filter(
            CabSlot.id == cab_slot_id
        ).first()

        if cab_slot:
            cab_slot.driver_id = driver_id
            db.commit()
            db.refresh(cab_slot)

        return cab_slot

    # NOTE: Currently disabled - endpoint commented out in supervisor/router.py
    # @staticmethod
    # async def modify_cab_slot_timing(
    #     cab_slot_id: int,
    #     new_time: str,
    #     db
    # ) -> Optional[CabSlot]:
    #     """Modify cab slot timing."""
    #     cab_slot = db.query(CabSlot).filter(
    #         CabSlot.id == cab_slot_id
    #     ).first()
    #
    #     if cab_slot:
    #         cab_slot.slot_time = new_time
    #         db.commit()
    #         db.refresh(cab_slot)
    #
    #     return cab_slot


    @staticmethod
    async def cancel_cab_slot(
        cab_slot_id: int,
        db
    ) -> Optional[CabSlot]:
        """Cancel a cab slot."""
        cab_slot = db.query(CabSlot).filter(
            CabSlot.id == cab_slot_id
        ).first()

        if cab_slot:
            from src.bookings.service import BookingService
            await BookingService.reassign_or_cancel_bookings_for_cab_slots(
                [cab_slot_id],
                db,
                reason="No alternative cab was available after the cab slot was cancelled.",
            )
            cab_slot.status = "cancelled"
            db.commit()
            db.refresh(cab_slot)

        return cab_slot

    @staticmethod
    async def update_cab_slot(
        cab_slot_id: int,
        db,
        driver_id: Optional[int] = None,
        status: Optional[str] = None,
    ) -> Optional[CabSlot]:
        """Update cab slot driver and/or status (active/cancelled)."""
        cab_slot = db.query(CabSlot).filter(CabSlot.id == cab_slot_id).first()
        if not cab_slot:
            return None
        if status == "cancelled" and cab_slot.status != "cancelled":
            from src.bookings.service import BookingService
            await BookingService.reassign_or_cancel_bookings_for_cab_slots(
                [cab_slot_id],
                db,
                reason="No alternative cab was available after the cab slot was cancelled.",
            )
        if driver_id is not None:
            cab_slot.driver_id = driver_id
        if status is not None and status in ("active", "cancelled"):
            cab_slot.status = status
        db.commit()
        db.refresh(cab_slot)
        return cab_slot

    @staticmethod
    async def delete_cab_slot(cab_slot_id: int, db) -> bool:
        """Delete a cab slot. Returns False if not found or if it has confirmed bookings."""
        cab_slot = db.query(CabSlot).filter(CabSlot.id == cab_slot_id).first()
        if not cab_slot:
            return False
        has_bookings = (
            db.query(Booking)
            .filter(
                Booking.cab_slot_id == cab_slot_id,
                Booking.status == "confirmed",
            )
            .first()
            is not None
        )
        if has_bookings:
            return False
        db.delete(cab_slot)
        db.commit()
        return True

    @staticmethod
    async def get_system_config(db) -> dict:
        """Get system configuration (all keys as string values). Merges default booking keys if missing."""
        from src.core.constants import (
            DEFAULT_BOOKING_WINDOW_OPEN_MINUTES,
            DEFAULT_BOOKING_WINDOW_CLOSE_MINUTES,
            DEFAULT_CANCELLATION_MINUTES,
            DEFAULT_BOOKING_EXPIRATION_MINUTES,
            DEFAULT_EMAIL_NOTIFICATION_MINUTES,
        )
        configs = db.query(SystemConfig).all()
        config = {cfg.config_key: cfg.config_value for cfg in configs}
        # Legacy: map booking_window_hours to booking_window_open_minutes if only old key exists
        if "booking_window_hours" in config and "booking_window_open_minutes" not in config:
            config["booking_window_open_minutes"] = str(int(config["booking_window_hours"]) * 60)
        # Ensure all four booking keys exist (for old DBs)
        defaults = {
            "booking_window_open_minutes": str(DEFAULT_BOOKING_WINDOW_OPEN_MINUTES),
            "booking_window_close_minutes": str(DEFAULT_BOOKING_WINDOW_CLOSE_MINUTES),
            "cancellation_minutes": str(DEFAULT_CANCELLATION_MINUTES),
            "booking_expiration_minutes": str(DEFAULT_BOOKING_EXPIRATION_MINUTES),
            "email_notification_minutes": str(DEFAULT_EMAIL_NOTIFICATION_MINUTES),
        }
        for k, v in defaults.items():
            if k not in config:
                config[k] = v
        return config

    # Booking settings keys (stored in system_config; used by business_logic and API)
    BOOKING_SETTINGS_KEYS = (
        "booking_window_open_minutes",
        "booking_window_close_minutes",
        "cancellation_minutes",
        "booking_expiration_minutes",
        "email_notification_minutes",
    )

    @staticmethod
    async def get_booking_settings(db) -> dict:
        """Get booking settings for API (four keys with defaults)."""
        from src.core.constants import (
            DEFAULT_BOOKING_WINDOW_OPEN_MINUTES,
            DEFAULT_BOOKING_WINDOW_CLOSE_MINUTES,
            DEFAULT_CANCELLATION_MINUTES,
            DEFAULT_BOOKING_EXPIRATION_MINUTES,
            DEFAULT_EMAIL_NOTIFICATION_MINUTES,
        )
        config = await CabService.get_system_config(db)
        defaults = {
            "booking_window_open_minutes": str(DEFAULT_BOOKING_WINDOW_OPEN_MINUTES),
            "booking_window_close_minutes": str(DEFAULT_BOOKING_WINDOW_CLOSE_MINUTES),
            "cancellation_minutes": str(DEFAULT_CANCELLATION_MINUTES),
            "booking_expiration_minutes": str(DEFAULT_BOOKING_EXPIRATION_MINUTES),
            "email_notification_minutes": str(DEFAULT_EMAIL_NOTIFICATION_MINUTES),
        }
        return {
            k: config.get(k, defaults[k])
            for k in CabService.BOOKING_SETTINGS_KEYS
        }

    @staticmethod
    async def update_booking_settings(data: dict, db) -> None:
        """Update booking settings (data: key -> string value)."""
        for key in CabService.BOOKING_SETTINGS_KEYS:
            if key in data and data[key] is not None:
                await CabService.update_system_config(key, str(data[key]), db)

    @staticmethod
    async def update_system_config(
        config_key: str,
        config_value: str,
        db
    ) -> Optional[SystemConfig]:
        """Update system configuration."""
        config = db.query(SystemConfig).filter(
            SystemConfig.config_key == config_key
        ).first()

        if config:
            config.config_value = config_value
            db.commit()
            db.refresh(config)
            return config

        # Create new config
        new_config = SystemConfig(
            config_key=config_key,
            config_value=config_value
        )
        db.add(new_config)
        db.commit()
        db.refresh(new_config)
        return new_config

    # NOTE: Currently disabled - endpoint commented out in supervisor/router.py
    # @staticmethod
    # async def get_cab_slot_time(cab_slot_id: int, db) -> Optional[str]:
    #     """Get current cab slot time."""
    #     cab_slot = db.query(CabSlot).filter(CabSlot.id == cab_slot_id).first()
    #     if cab_slot and cab_slot.slot_time:
    #         return str(cab_slot.slot_time)
    #     return None

    @staticmethod
    async def notify_cab_assignment(cab_slot_id: int, db):
        """Notify all users when cab is assigned to their booking."""
        cab_slot = db.query(CabSlot).filter(CabSlot.id == cab_slot_id).first()
        if not cab_slot:
            return

        cab = db.query(Cab).filter(Cab.id == cab_slot.cab_id).first()
        if not cab:
            return

        bookings = db.query(Booking).filter(
            Booking.cab_slot_id == cab_slot_id,
            Booking.status == "confirmed"
        ).all()

        for booking in bookings:
            employee = db.query(User).filter(User.id == booking.employee_id).first()
            if employee:
                await EmailService.send_update_email(
                    employee_email=employee.email,
                    employee_name=employee.name,
                    booking_details={
                        "slot_date": str(cab_slot.slot_date),
                        "slot_time": str(cab_slot.slot_time) if cab_slot.slot_time else "N/A"
                    },
                    updates=[{
                        "field": "Cab Assignment",
                        "old_value": "Not assigned",
                        "new_value": f"Cab {cab.cab_number}"
                    }]
                )

    @staticmethod
    async def notify_cab_cancellation(cab_slot_id: int, db):
        """Notify all users when cab slot is cancelled."""
        bookings = db.query(Booking).filter(
            Booking.cab_slot_id == cab_slot_id,
            Booking.status == "confirmed"
        ).all()

        cab_slot = db.query(CabSlot).filter(CabSlot.id == cab_slot_id).first()
        if not cab_slot:
            return

        # Cancel all bookings
        for booking in bookings:
            booking.status = "cancelled"
            booking.cancelled_at = datetime.now(timezone.utc)
            
            employee = db.query(User).filter(User.id == booking.employee_id).first()
            if employee:
                await EmailService.send_cancellation_email(
                    employee_email=employee.email,
                    employee_name=employee.name,
                    booking_details={
                        "slot_date": str(cab_slot.slot_date),
                        "slot_time": str(cab_slot.slot_time) if cab_slot.slot_time else "N/A"
                    },
                    reason="Cab cancelled by supervisor"
                )
        
        db.commit()

    # NOTE: Currently disabled - endpoint commented out in supervisor/router.py
    # @staticmethod
    # async def notify_timing_change(cab_slot_id: int, old_time: str, new_time: str, db):
    #     """Notify all users when cab slot timing is changed."""
    #     bookings = db.query(Booking).filter(
    #         Booking.cab_slot_id == cab_slot_id,
    #         Booking.status == "confirmed"
    #     ).all()
    #
    #     cab_slot = db.query(CabSlot).filter(CabSlot.id == cab_slot_id).first()
    #     if not cab_slot:
    #         return
    #
    #     for booking in bookings:
    #         employee = db.query(User).filter(User.id == booking.employee_id).first()
    #         if employee:
    #             await EmailService.send_update_email(
    #                 employee_email=employee.email,
    #                 employee_name=employee.name,
    #                 booking_details={
    #                     "slot_date": str(cab_slot.slot_date),
    #                     "slot_time": new_time
    #                 },
    #                 updates=[{
    #                     "field": "Time",
    #                     "old_value": old_time,
    #                     "new_value": new_time
    #                 }]
    #             )
