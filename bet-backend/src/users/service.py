"""User management service."""
from typing import List, Optional
from datetime import datetime, timezone
from src.users.models import User, Driver, SupervisorCreate, DriverCreate


class UserService:
    """User management service (employees and supervisors unified)."""

    @staticmethod
    async def get_or_create_employee_from_sso(
        email: str,
        name: str,
        employee_id: str,
        db
    ) -> User:
        """Get or create user from SSO data."""
        user = db.query(User).filter(
            User.email == email
        ).first()

        if user:
            user.last_login = datetime.now(timezone.utc)
            db.commit()
            return user

        # Auto-register new employee
        new_user = User(
            email=email,
            name=name,
            employee_id=employee_id,
            role="employee"
        )
        db.add(new_user)
        db.commit()
        db.refresh(new_user)
        return new_user

    @staticmethod
    async def get_employee_by_email(email: str, db) -> Optional[User]:
        """Get user by email."""
        return db.query(User).filter(
            User.email == email
        ).first()

    @staticmethod
    async def get_or_create_employee_by_email(
        email: str,
        name: Optional[str] = None,
        employee_id: Optional[str] = None,
        db=None,
    ) -> User:
        """Get user by email or create minimal user for OTP login (passwordless)."""
        user = db.query(User).filter(User.email == email).first()
        if user:
            user.last_login = datetime.now(timezone.utc)
            db.commit()
            db.refresh(user)
            return user
        # Create minimal user: name from email prefix or "User", no password
        display_name = name or (email.split("@")[0] if "@" in email else "User")
        new_user = User(
            email=email,
            name=display_name,
            employee_id=employee_id,
            role="employee",
        )
        db.add(new_user)
        db.commit()
        db.refresh(new_user)
        return new_user

    @staticmethod
    async def register(
        email: str,
        name: str,
        db,
        employee_id: Optional[str] = None,
    ) -> Optional[User]:
        """Register a new user (employee by default). Returns None if email exists. Passwordless."""
        existing = db.query(User).filter(User.email == email).first()
        if existing:
            return None
        user = User(
            email=email,
            name=name,
            employee_id=employee_id,
            role="employee",
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return user

    @staticmethod
    async def list_users(db, role: Optional[str] = None) -> List[User]:
        """List users. If role is None, return employee+supervisor; else filter by role."""
        q = db.query(User).filter(User.role != "admin")
        if role is not None:
            q = q.filter(User.role == role)
        return q.all()

    @staticmethod
    async def get_employee_by_id(employee_id: int, db) -> Optional[User]:
        """Get user by ID."""
        return db.query(User).filter(
            User.id == employee_id
        ).first()

    @staticmethod
    async def list_employees(db, skip: int = 0, limit: int = 100) -> List[User]:
        """List all employees (users with role='employee')."""
        return db.query(User).filter(User.role == "employee").offset(skip).limit(limit).all()

    @staticmethod
    async def update_employee_role(
        employee_id: int,
        role: str,
        db
    ) -> Optional[User]:
        """Update user role."""
        user = db.query(User).filter(
            User.id == employee_id
        ).first()

        if user:
            user.role = role
            db.commit()
            db.refresh(user)

        return user

    @staticmethod
    async def list_supervisors(db) -> List[User]:
        """List all supervisors (users with role='supervisor')."""
        return db.query(User).filter(
            User.role == "supervisor",
            User.is_active == True
        ).all()

    @staticmethod
    async def create_supervisor(
        supervisor_data: SupervisorCreate,
        db
    ) -> Optional[User]:
        """Create a new supervisor (passwordless; no password_hash)."""
        # Check if email already exists
        existing = db.query(User).filter(
            User.email == supervisor_data.email
        ).first()
        
        if existing:
            return None
        
        supervisor = User(
            email=supervisor_data.email,
            name=supervisor_data.name,
            employee_id=supervisor_data.employee_id or None,
            role="supervisor",
        )
        db.add(supervisor)
        db.commit()
        db.refresh(supervisor)
        return supervisor

    @staticmethod
    async def update_supervisor(
        supervisor_id: int,
        supervisor_data: SupervisorCreate,
        db,
        is_active: Optional[bool] = None,
    ) -> Optional[User]:
        """Update a supervisor."""
        supervisor = db.query(User).filter(
            User.id == supervisor_id,
            User.role == "supervisor"
        ).first()
        
        if supervisor:
            supervisor.email = supervisor_data.email
            supervisor.name = supervisor_data.name
            supervisor.employee_id = supervisor_data.employee_id or None
            if is_active is not None:
                supervisor.is_active = is_active
            db.commit()
            db.refresh(supervisor)
        
        return supervisor

    @staticmethod
    async def list_drivers(db, active_only: bool = True) -> List[Driver]:
        """List drivers. If active_only=True, only return active ones."""
        q = db.query(Driver)
        if active_only:
            q = q.filter(Driver.is_active == True)
        return q.all()

    @staticmethod
    async def delete_driver(driver_id: int, db) -> bool:
        """Hard-delete driver. Unlinks from cab_slots first. Returns False if not found."""
        driver = db.query(Driver).filter(Driver.id == driver_id).first()
        if not driver:
            return False
        from src.cabs.models import CabSlot
        db.query(CabSlot).filter(CabSlot.driver_id == driver_id).update({CabSlot.driver_id: None}, synchronize_session=False)
        db.delete(driver)
        db.commit()
        return True

    @staticmethod
    async def delete_supervisor(supervisor_id: int, db) -> bool:
        """Hard-delete supervisor (remove user). Returns False if not found or if user has bookings."""
        user = db.query(User).filter(
            User.id == supervisor_id, User.role == "supervisor"
        ).first()
        if not user:
            return False
        from src.bookings.models import Booking
        if db.query(Booking).filter(Booking.employee_id == supervisor_id).first():
            return False  # refuse if they have bookings
        db.delete(user)
        db.commit()
        return True

    @staticmethod
    async def set_driver_availability(driver_id: int, is_available: bool, db) -> bool:
        """Set Driver.is_active. Returns False if driver not found."""
        driver = db.query(Driver).filter(Driver.id == driver_id).first()
        if not driver:
            return False
        if is_available is False and driver.is_active:
            from src.cabs.models import CabSlot
            from src.bookings.service import BookingService
            slot_ids = [s.id for s in db.query(CabSlot).filter(CabSlot.driver_id == driver_id).all()]
            if slot_ids:
                await BookingService.reassign_or_cancel_bookings_for_cab_slots(
                    slot_ids,
                    db,
                    reason="No alternative cab was available after a driver was disabled.",
                )
            from src.cabs.models import Cab
            db.query(CabSlot).filter(CabSlot.driver_id == driver_id).update(
                {CabSlot.driver_id: None, CabSlot.status: "cancelled"},
                synchronize_session=False,
            )
            db.query(Cab).filter(Cab.driver_id == driver_id).update(
                {Cab.driver_id: None},
                synchronize_session=False,
            )
        driver.is_active = is_available
        db.commit()
        return True

    @staticmethod
    async def create_driver(
        driver_data: DriverCreate,
        db
    ) -> Optional[Driver]:
        """Create a new driver."""
        # Check if phone number already exists
        existing = db.query(Driver).filter(
            Driver.phone_number == driver_data.phone_number
        ).first()
        
        if existing:
            return None
        
        driver = Driver(
            name=driver_data.name,
            phone_number=driver_data.phone_number
        )
        db.add(driver)
        db.commit()
        db.refresh(driver)
        return driver

    @staticmethod
    async def update_driver(
        driver_id: int,
        driver_data: DriverCreate,
        db,
        is_active: Optional[bool] = None,
    ) -> Optional[Driver]:
        """Update a driver."""
        driver = db.query(Driver).filter(
            Driver.id == driver_id
        ).first()
        
        if driver:
            if is_active is False and driver.is_active:
                from src.cabs.models import CabSlot, Cab
                from src.bookings.service import BookingService
                slot_ids = [s.id for s in db.query(CabSlot).filter(CabSlot.driver_id == driver_id).all()]
                if slot_ids:
                    await BookingService.reassign_or_cancel_bookings_for_cab_slots(
                        slot_ids,
                        db,
                        reason="No alternative cab was available after a driver was disabled.",
                    )
                db.query(CabSlot).filter(CabSlot.driver_id == driver_id).update(
                    {CabSlot.driver_id: None, CabSlot.status: "cancelled"},
                    synchronize_session=False,
                )
                db.query(Cab).filter(Cab.driver_id == driver_id).update(
                    {Cab.driver_id: None},
                    synchronize_session=False,
                )
            driver.name = driver_data.name
            driver.phone_number = driver_data.phone_number
            if is_active is not None:
                driver.is_active = is_active
            db.commit()
            db.refresh(driver)
        
        return driver
