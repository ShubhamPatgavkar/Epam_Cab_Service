"""Admin API routes: get_users, supervisor/driver/cab/ts CRUD."""
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from src.users.models import (
    UserResponse,
    SupervisorCreate,
    SupervisorResponse,
    DriverCreate,
    DriverResponse,
)
from src.users.service import UserService
from src.auth.dependencies import get_current_admin
from src.cabs.service import CabService, InactiveCabAssignmentError
from src.cabs.models import CabResponse, TimeSlotResponse, CabSlotResponse
from src.database import get_db

router = APIRouter(prefix="/admin", tags=["admin"])


# --- Request schemas ---
class SupervisorUpdateRequest(BaseModel):
    user_id: int


class SupervisorEditRequest(BaseModel):
    supervisor_id: int
    email: str
    name: str
    employee_id: Optional[str] = None
    is_active: Optional[bool] = None


class SupervisorDeleteRequest(BaseModel):
    supervisor_id: int


class DriverUpdateRequest(BaseModel):
    driver_id: int
    name: str
    phone_number: str
    is_active: Optional[bool] = None


class DriverDeleteRequest(BaseModel):
    driver_id: int


class CabCreateRequest(BaseModel):
    cab_number: str
    capacity: int
    cab_type: str


class CabUpdateRequest(BaseModel):
    cab_id: int
    cab_number: Optional[str] = None
    capacity: Optional[int] = None
    cab_type: Optional[str] = None
    driver_id: Optional[int] = None
    is_active: Optional[bool] = None


class CabDeleteRequest(BaseModel):
    cab_id: int


class TimeslotCreateRequest(BaseModel):
    label: str
    slot_time: str
    direction: str


class TimeslotUpdateRequest(BaseModel):
    timeslot_id: int
    label: Optional[str] = None
    slot_time: Optional[str] = None
    direction: Optional[str] = None
    is_active: Optional[bool] = None


class TimeslotDeleteRequest(BaseModel):
    timeslot_id: int


class CabSlotsAssignRequest(BaseModel):
    cab_id: int
    driver_id: Optional[int] = None  # 0 or null = unassigned
    time_slot_id: int
    slot_date: str


class CabSlotUpdateRequest(BaseModel):
    cab_slot_id: int
    driver_id: Optional[int] = None
    status: Optional[str] = None


class CabSlotDeleteRequest(BaseModel):
    cab_slot_id: int


class BookClientRequest(BaseModel):
    cab_slot_id: int
    client_name: str


class BookingSettingsResponse(BaseModel):
    """Booking settings (minutes)."""
    booking_window_open_minutes: int
    booking_window_close_minutes: int
    cancellation_minutes: int
    booking_expiration_minutes: int
    email_notification_minutes: int


class BookingSettingsUpdate(BaseModel):
    """Update booking settings (all optional)."""
    booking_window_open_minutes: Optional[int] = None
    booking_window_close_minutes: Optional[int] = None
    cancellation_minutes: Optional[int] = None
    booking_expiration_minutes: Optional[int] = None
    email_notification_minutes: Optional[int] = None


# --- Users ---
@router.get("/get_users", response_model=List[UserResponse])
async def get_users(
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """List all non-admin users (employees and supervisors)."""
    return await UserService.list_users(db, role=None)


@router.get("/get_users/{role}", response_model=List[UserResponse])
async def get_users_by_role(
    role: str,
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """List users by role. Role: 'emp' (employees) or 'supervisor'."""
    if role not in ("emp", "supervisor"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="role must be 'emp' or 'supervisor'",
        )
    r = "employee" if role == "emp" else "supervisor"
    return await UserService.list_users(db, role=r)


# --- Supervisor ---
@router.put("/supervisor/update", response_model=UserResponse)
async def supervisor_update(
    data: SupervisorUpdateRequest,
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """Promote a user to supervisor."""
    user = await UserService.update_employee_role(
        data.user_id, "supervisor", db
    )
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    return user


@router.post("/supervisor/make", response_model=SupervisorResponse)
async def supervisor_make(
    data: SupervisorCreate,
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """Create a new supervisor."""
    sup = await UserService.create_supervisor(data, db)
    if not sup:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to create supervisor (email may exist)",
        )
    return sup


@router.put("/supervisor/edit", response_model=SupervisorResponse)
async def supervisor_edit(
    data: SupervisorEditRequest,
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """Edit a supervisor."""
    sup = await UserService.update_supervisor(
        data.supervisor_id,
        SupervisorCreate(
            email=data.email,
            name=data.name,
            employee_id=data.employee_id,
        ),
        db,
        is_active=data.is_active,
    )
    if not sup:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Supervisor not found",
        )
    return sup


@router.get("/settings/booking", response_model=BookingSettingsResponse)
async def get_booking_settings(
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """Get booking settings (admin)."""
    raw = await CabService.get_booking_settings(db)
    return BookingSettingsResponse(
        booking_window_open_minutes=int(raw.get("booking_window_open_minutes", 840)),
        booking_window_close_minutes=int(raw.get("booking_window_close_minutes", 30)),
        cancellation_minutes=int(raw.get("cancellation_minutes", 20)),
        booking_expiration_minutes=int(raw.get("booking_expiration_minutes", 15)),
        email_notification_minutes=int(raw.get("email_notification_minutes", 5)),
    )


@router.put("/settings/booking", response_model=BookingSettingsResponse)
async def update_booking_settings(
    data: BookingSettingsUpdate,
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """Update booking settings (admin)."""
    raw = await CabService.get_booking_settings(db)
    updates = {
        "booking_window_open_minutes": raw.get("booking_window_open_minutes", "840"),
        "booking_window_close_minutes": raw.get("booking_window_close_minutes", "30"),
        "cancellation_minutes": raw.get("cancellation_minutes", "20"),
        "booking_expiration_minutes": raw.get("booking_expiration_minutes", "15"),
        "email_notification_minutes": raw.get("email_notification_minutes", "5"),
    }
    if data.booking_window_open_minutes is not None:
        updates["booking_window_open_minutes"] = str(data.booking_window_open_minutes)
    if data.booking_window_close_minutes is not None:
        updates["booking_window_close_minutes"] = str(data.booking_window_close_minutes)
    if data.cancellation_minutes is not None:
        updates["cancellation_minutes"] = str(data.cancellation_minutes)
    if data.booking_expiration_minutes is not None:
        updates["booking_expiration_minutes"] = str(data.booking_expiration_minutes)
    if data.email_notification_minutes is not None:
        updates["email_notification_minutes"] = str(data.email_notification_minutes)
    await CabService.update_booking_settings(updates, db)
    return BookingSettingsResponse(
        booking_window_open_minutes=int(updates["booking_window_open_minutes"]),
        booking_window_close_minutes=int(updates["booking_window_close_minutes"]),
        cancellation_minutes=int(updates["cancellation_minutes"]),
        booking_expiration_minutes=int(updates["booking_expiration_minutes"]),
        email_notification_minutes=int(updates["email_notification_minutes"]),
    )


@router.delete("/supervisor/delete")
async def supervisor_delete(
    data: SupervisorDeleteRequest,
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """Delete supervisor (remove user). Fails if they have bookings."""
    ok = await UserService.delete_supervisor(data.supervisor_id, db)
    if not ok:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Supervisor not found or has bookings",
        )
    return {"message": "Supervisor removed"}


# --- Driver ---
@router.post("/driver/make", response_model=DriverResponse)
async def driver_make(
    data: DriverCreate,
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """Create a new driver."""
    d = await UserService.create_driver(data, db)
    if not d:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to create driver (phone may exist)",
        )
    return d


@router.put("/driver/update", response_model=DriverResponse)
async def driver_update(
    data: DriverUpdateRequest,
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """Update a driver."""
    d = await UserService.update_driver(
        data.driver_id,
        DriverCreate(
            name=data.name,
            phone_number=data.phone_number,
        ),
        db,
        is_active=data.is_active,
    )
    if not d:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Driver not found",
        )
    return d


@router.delete("/driver/delete")
async def driver_delete(
    data: DriverDeleteRequest,
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """Delete a driver (remove from database)."""
    ok = await UserService.delete_driver(data.driver_id, db)
    if not ok:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Driver not found",
        )
    return {"message": "Driver removed"}


@router.get("/driver/get_all", response_model=List[DriverResponse])
async def driver_get_all(
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """List all drivers (including inactive)."""
    return await UserService.list_drivers(db, active_only=False)


@router.get("/cab/get_all", response_model=List[CabResponse])
async def cab_get_all(
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """List all cabs (including inactive)."""
    cabs = await CabService.get_all_cabs(db, active_only=False)
    return [CabResponse.model_validate(c) for c in cabs]


@router.get("/ts/get_all", response_model=List[TimeSlotResponse])
async def ts_get_all(
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """List all time slots (including inactive)."""
    slots = await CabService.get_all_timeslots(db, active_only=False)
    return [TimeSlotResponse.model_validate(ts) for ts in slots]


@router.get("/cab_slots", response_model=List[CabSlotResponse])
async def admin_get_cab_slots(
    slot_date: str,
    time_slot_id: int,
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """Get cab slots for a date and time slot (including cancelled for manage page)."""
    slots = await CabService.get_cab_slots_for_timeslot(
        slot_date, time_slot_id, db, active_only=False
    )
    return [CabSlotResponse.model_validate(s) for s in slots]


@router.post("/cab_slots/assign", response_model=CabSlotResponse)
async def admin_assign_cab_slot(
    data: CabSlotsAssignRequest,
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """Create or update a cab slot: assign cab and driver for the timeslot and date."""
    try:
        cab_slot = await CabService.create_or_assign_cab_slot(
            data.cab_id, data.driver_id, data.time_slot_id, data.slot_date, db
        )
    except InactiveCabAssignmentError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot assign an inactive cab",
        )
    if not cab_slot:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cab or time slot not found",
        )
    return CabSlotResponse.model_validate(cab_slot)


@router.put("/cab_slots/update", response_model=CabSlotResponse)
async def admin_update_cab_slot(
    data: CabSlotUpdateRequest,
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """Update cab slot driver and/or status (active/cancelled)."""
    cab_slot = await CabService.update_cab_slot(
        data.cab_slot_id, db,
        driver_id=data.driver_id,
        status=data.status,
    )
    if not cab_slot:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cab slot not found",
        )
    return CabSlotResponse.model_validate(cab_slot)


@router.delete("/cab_slots/delete")
async def admin_delete_cab_slot(
    data: CabSlotDeleteRequest,
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """Delete a cab slot. Fails if it has confirmed bookings."""
    ok = await CabService.delete_cab_slot(data.cab_slot_id, db)
    if not ok:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cab slot not found or has confirmed bookings",
        )
    return {"message": "Cab slot removed"}


@router.post("/book_client", response_model=CabSlotResponse)
async def book_client(
    data: BookClientRequest,
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """Lock an entire cab for a priority client."""
    from src.bookings.service import BookingService

    cab_slot = await BookingService.book_cab_for_client(
        data.cab_slot_id, data.client_name, db
    )
    if not cab_slot:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cab slot not found, already locked, or inactive",
        )
    return CabSlotResponse.model_validate(cab_slot)


# --- Cab ---
@router.put("/cab/update", response_model=CabResponse)
async def cab_update(
    data: CabUpdateRequest,
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """Update cab attributes."""
    cab = await CabService.update_cab(
        data.cab_id,
        db,
        cab_number=data.cab_number,
        capacity=data.capacity,
        cab_type=data.cab_type,
        driver_id=data.driver_id,
        is_active=data.is_active,
    )
    if not cab:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cab not found",
        )
    return cab


@router.post("/cab/make", response_model=CabResponse)
async def cab_make(
    data: CabCreateRequest,
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """Create a new cab."""
    cab = await CabService.create_cab(
        data.cab_number, data.capacity, data.cab_type, db
    )
    if not cab:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cab number already exists",
        )
    return cab


@router.delete("/cab/delete")
async def cab_delete(
    data: CabDeleteRequest,
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """Delete a cab (remove from database)."""
    ok = await CabService.delete_cab(data.cab_id, db)
    if not ok:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cab not found",
        )
    return {"message": "Cab removed"}


# --- Timeslot ---
@router.put("/ts/update", response_model=TimeSlotResponse)
async def ts_update(
    data: TimeslotUpdateRequest,
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """Update a timeslot."""
    ts = await CabService.update_timeslot(
        data.timeslot_id,
        db,
        slot_time=data.slot_time,
        direction=data.direction,
        is_active=data.is_active,
        label=data.label,
    )
    if not ts:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Timeslot not found",
        )
    return ts


@router.post("/ts/make", response_model=TimeSlotResponse)
async def ts_make(
    data: TimeslotCreateRequest,
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """Create a new timeslot."""
    ts = await CabService.create_timeslot(
        data.slot_time, data.direction, db, label=data.label
    )
    return ts


@router.delete("/ts/delete")
async def ts_delete(
    data: TimeslotDeleteRequest,
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """Hard-delete a timeslot from the database. Fails if any cab slot under it has confirmed bookings."""
    ok = await CabService.delete_timeslot(data.timeslot_id, db)
    if not ok:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Timeslot not found or has confirmed bookings",
        )
    return {"message": "Timeslot removed"}
