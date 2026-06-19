#!/usr/bin/env python3
"""
Seed the database with authentic sample data (EPAM-style users, Indian drivers/cabs, realistic slots and bookings).

Usage (from bet-backend directory):
  uv run python scripts/seed_local_db.py
  uv run python scripts/seed_local_db.py --db ./cab_booking.db
  uv run python scripts/seed_local_db.py --dry-run   # preview without committing

Uses DATABASE_URL from .env by default (same as the app).
"""
import argparse
import os
import sys
from datetime import date, datetime, time, timedelta, timezone

_SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
_PROJECT_ROOT = os.path.dirname(_SCRIPT_DIR)
if _PROJECT_ROOT not in sys.path:
    sys.path.insert(0, _PROJECT_ROOT)

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from src.database import Base
from src.config import settings
from src.users.models import User, Driver
from src.cabs.models import Cab, TimeSlot, CabSlot, SystemConfig
from src.bookings.models import Booking
from src.notifications.models import Notification


def _utc_now():
    return datetime.now(timezone.utc)


def get_engine_and_session(db_url: str):
    """Create engine and session for the given database URL."""
    engine = create_engine(
        db_url,
        connect_args={"check_same_thread": False} if "sqlite" in db_url else {},
    )
    session_factory = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    return engine, session_factory


# Authentic-looking data: Indian names, EPAM-style emails, MH cab numbers, +91 phones
USERS_DATA = [
    {"email": "priya.sharma@epam.com", "name": "Priya Sharma", "employee_id": "EPM001234", "role": "employee"},
    {"email": "rahul.verma@epam.com", "name": "Rahul Verma", "employee_id": "EPM001235", "role": "employee"},
    {"email": "anita.patil@epam.com", "name": "Anita Patil", "employee_id": "EPM001236", "role": "employee"},
    {"email": "vikram.singh@epam.com", "name": "Vikram Singh", "employee_id": "EPM001237", "role": "employee"},
    {"email": "kavita.reddy@epam.com", "name": "Kavita Reddy", "employee_id": "EPM001238", "role": "employee"},
    {"email": "suresh.kumar@epam.com", "name": "Suresh Kumar", "employee_id": "EPM001239", "role": "employee"},
    {"email": "meera.iyer@epam.com", "name": "Meera Iyer", "employee_id": "EPM001240", "role": "employee"},
    {"email": "arjun.nair@epam.com", "name": "Arjun Nair", "employee_id": "EPM001241", "role": "employee"},
    {"email": "employee@example.com", "name": "Employee", "employee_id": "EPM001245", "role": "employee"},
    {"email": "deepa.murthy@epam.com", "name": "Deepa Murthy", "employee_id": "EPM001242", "role": "supervisor"},
    {"email": "supervisor@example.com", "name": "Supervisor", "employee_id": "EPM001243", "role": "supervisor"},
    {"email": "rajesh.gupta@epam.com", "name": "Rajesh Gupta", "employee_id": "EPM001246", "role": "admin"},
    {"email": "admin@example.com", "name": "Admin", "employee_id": "EPM001244", "role": "admin"},
]

DRIVERS_DATA = [
    {"name": "Ramesh Deshmukh", "phone_number": "+919876543201"},
    {"name": "Sandeep Kulkarni", "phone_number": "+919876543202"},
    {"name": "Manoj Jadhav", "phone_number": "+919876543203"},
    {"name": "Prakash Gaikwad", "phone_number": "+919876543204"},
    {"name": "Dilip Shinde", "phone_number": "+919876543205"},
]

# Time slots: morning metro->office, evening office->metro (typical office shuttle times)
TIME_SLOTS_DATA = [
    {"label": "7:30 AM Metro to Office", "slot_time": time(7, 30), "direction": "metro_to_office"},
    {"label": "8:00 AM Metro to Office", "slot_time": time(8, 0), "direction": "metro_to_office"},
    {"label": "8:30 AM Metro to Office", "slot_time": time(8, 30), "direction": "metro_to_office"},
    {"label": "9:00 AM Metro to Office", "slot_time": time(9, 0), "direction": "metro_to_office"},
    {"label": "5:30 PM Office to Metro", "slot_time": time(17, 30), "direction": "office_to_metro"},
    {"label": "6:00 PM Office to Metro", "slot_time": time(18, 0), "direction": "office_to_metro"},
    {"label": "6:30 PM Office to Metro", "slot_time": time(18, 30), "direction": "office_to_metro"},
    {"label": "7:00 PM Office to Metro", "slot_time": time(19, 0), "direction": "office_to_metro"},
]

# Cabs: Indian registration style (MH-12 = Pune RTO), capacity 4 or 7, type Sedan/Innova
CABS_DATA = [
    {"cab_number": "MH-12-AB-1234", "capacity": 4, "cab_type": "Sedan"},
    {"cab_number": "MH-12-CD-5678", "capacity": 4, "cab_type": "Sedan"},
    {"cab_number": "MH-12-EF-9012", "capacity": 7, "cab_type": "Innova"},
    {"cab_number": "MH-12-GH-3456", "capacity": 7, "cab_type": "Innova"},
    {"cab_number": "MH-12-IJ-7890", "capacity": 4, "cab_type": "Ertiga"},
]

SYSTEM_CONFIG_DATA = [
    ("booking_window_open_minutes", "840", "Minutes before timeslot booking opens (14h)"),
    ("booking_window_close_minutes", "30", "Minutes before timeslot booking closes"),
    ("cancellation_minutes", "20", "Minutes before timeslot cancellation is blocked"),
    ("booking_expiration_minutes", "15", "Minutes after timeslot tickets disappear"),
    ("email_notification_minutes", "5", "Minutes before timeslot to send booking details email"),
    ("notification_minutes", "30", "Minutes before slot to notify"),
]


def seed(session, dry_run: bool = False):
    """Insert authentic sample data. Uses existing session; if dry_run, rollback at end."""
    # --- Users ---
    for u in USERS_DATA:
        existing = session.query(User).filter(User.email == u["email"]).first()
        if not existing:
            session.add(User(**u, is_active=True))
            if not dry_run:
                print(f"  + User: {u['email']} ({u['role']})")
    session.flush()

    # --- Drivers ---
    for d in DRIVERS_DATA:
        existing = session.query(Driver).filter(Driver.phone_number == d["phone_number"]).first()
        if not existing:
            session.add(Driver(**d, is_active=True))
            if not dry_run:
                print(f"  + Driver: {d['name']} ({d['phone_number']})")
    session.flush()

    drivers = session.query(Driver).filter(Driver.is_active).all()
    driver_ids = [d.id for d in drivers]

    # --- Cabs (assign first N drivers to cabs) ---
    for i, c in enumerate(CABS_DATA):
        existing = session.query(Cab).filter(Cab.cab_number == c["cab_number"]).first()
        if not existing:
            driver_id = driver_ids[i % len(driver_ids)] if driver_ids else None
            session.add(Cab(**c, driver_id=driver_id, is_active=True))
            if not dry_run:
                print(f"  + Cab: {c['cab_number']} ({c['cab_type']}, cap {c['capacity']})")
    session.flush()

    # --- Time slots ---
    for ts in TIME_SLOTS_DATA:
        existing = (
            session.query(TimeSlot)
            .filter(
                TimeSlot.slot_time == ts["slot_time"],
                TimeSlot.direction == ts["direction"],
            )
            .first()
        )
        if not existing:
            session.add(TimeSlot(**ts, is_active=True))
            if not dry_run:
                print(f"  + TimeSlot: {ts['label']}")
    session.flush()

    # --- Cab slots: next 7 days, each cab × each time slot ---
    cabs = session.query(Cab).filter(Cab.is_active).all()
    time_slots = session.query(TimeSlot).filter(TimeSlot.is_active).all()
    today = date.today()
    cab_slots_added = 0
    for day_offset in range(7):
        slot_date = today + timedelta(days=day_offset)
        for cab in cabs:
            for ts in time_slots:
                existing = (
                    session.query(CabSlot)
                    .filter(
                        CabSlot.cab_id == cab.id,
                        CabSlot.time_slot_id == ts.id,
                        CabSlot.slot_date == slot_date,
                    )
                    .first()
                )
                if not existing:
                    driver_id = cab.driver_id or (driver_ids[0] if driver_ids else None)
                    session.add(
                        CabSlot(
                            cab_id=cab.id,
                            time_slot_id=ts.id,
                            driver_id=driver_id,
                            slot_date=slot_date,
                            slot_time=ts.slot_time,
                            current_capacity=0,
                            max_capacity=cab.capacity,
                            status="active",
                        )
                    )
                    cab_slots_added += 1
    if not dry_run and cab_slots_added:
        print(
            f"  + CabSlots: {cab_slots_added} new "
            f"(up to 7 days × {len(cabs)} cabs × {len(time_slots)} slots)"
        )

    # --- System config ---
    for key, value, desc in SYSTEM_CONFIG_DATA:
        existing = session.query(SystemConfig).filter(SystemConfig.config_key == key).first()
        if not existing:
            session.add(SystemConfig(config_key=key, config_value=value, description=desc))
            if not dry_run:
                print(f"  + SystemConfig: {key}={value}")

    session.flush()

    # --- Bookings: assign several employees to cab_slots (today and tomorrow) ---
    employees = session.query(User).filter(User.role == "employee", User.is_active).all()
    cab_slots = (
        session.query(CabSlot)
        .filter(CabSlot.status == "active", CabSlot.slot_date.in_([today, today + timedelta(days=1)]))
        .order_by(CabSlot.slot_date, CabSlot.slot_time)
        .all()
    )
    for i, emp in enumerate(employees):
        # Each employee gets 1–2 bookings across different slots
        for j in range(min(2, len(cab_slots))):
            slot = cab_slots[(i + j) % len(cab_slots)]
            if slot.current_capacity >= slot.max_capacity:
                continue
            existing = (
                session.query(Booking)
                .filter(
                    Booking.employee_id == emp.id,
                    Booking.cab_slot_id == slot.id,
                    Booking.status.in_(["confirmed", "completed"]),
                )
                .first()
            )
            if not existing:
                session.add(
                    Booking(
                        employee_id=emp.id,
                        cab_slot_id=slot.id,
                        status="confirmed",
                    )
                )
                slot.current_capacity += 1
                if not dry_run:
                    print(f"  + Booking: {emp.email} -> slot {slot.id} ({slot.slot_date} {slot.slot_time})")
    session.flush()

    # --- Notifications: a few in-app notifications for users ---
    users_with_id = session.query(User).filter(User.is_active).limit(5).all()
    bookings = session.query(Booking).filter(Booking.status == "confirmed").limit(3).all()
    notifications_data = [
        ("Cab reminder", "Your cab for 8:00 AM Metro to Office will arrive in 30 minutes."),
        ("Booking confirmed", "Your booking for 6:00 PM Office to Metro has been confirmed."),
        ("Slot update", "Driver for MH-12-AB-1234 has been assigned for your upcoming trip."),
    ]
    for u in users_with_id:
        for title, message in notifications_data[:2]:  # 2 notifications per user
            existing = (
                session.query(Notification)
                .filter(Notification.user_id == u.id, Notification.title == title, Notification.message == message)
                .first()
            )
            if not existing:
                booking_id = bookings[0].id if bookings and u.id == bookings[0].employee_id else None
                session.add(
                    Notification(
                        user_id=u.id,
                        booking_id=booking_id,
                        title=title,
                        message=message,
                        is_read=(u.id % 2 == 0),
                    )
                )
                if not dry_run:
                    print(f"  + Notification: {u.email} — {title}")
    if not dry_run and users_with_id:
        print(f"  + Notifications: {len(users_with_id) * 2} total")

    if dry_run:
        session.rollback()
    else:
        session.commit()


def main():
    parser = argparse.ArgumentParser(
        description="Seed database with authentic sample data (EPAM-style users, Indian drivers/cabs, slots, bookings)."
    )
    parser.add_argument(
        "--db",
        default=None,
        help="Database URL (default: from .env / settings, e.g. sqlite:///./cab_booking.db)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Do not commit; rollback after inserting (preview only).",
    )
    args = parser.parse_args()

    db_url = args.db or os.environ.get("DATABASE_URL") or settings.database_url
    if db_url and not db_url.startswith("sqlite://") and not db_url.startswith("postgresql://") and "://" not in db_url:
        if not db_url.endswith(".db"):
            db_url = os.path.join(db_url, "cab_booking.db") if os.path.isdir(db_url) else db_url
        db_url = "sqlite:///./" + db_url.lstrip("./")

    print(f"Database: {db_url}")
    if args.dry_run:
        print("Dry run: changes will be rolled back.")

    engine, session_factory = get_engine_and_session(db_url)
    Base.metadata.create_all(bind=engine)
    print("Tables created/verified.")

    session = session_factory()
    try:
        seed(session, dry_run=args.dry_run)
    finally:
        session.close()

    print("Done.")


if __name__ == "__main__":
    main()
