"""Supervisor API routes: get_cabs, assign_cabs, availability (driver, cab)."""
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from typing import Optional, List
from src.cabs.service import CabService, InactiveCabAssignmentError
from src.users.service import UserService
from src.auth.dependencies import get_current_supervisor
from src.database import get_db
from src.cabs.models import CabResponse, TimeSlotResponse, CabSlotResponse
from src.users.models import DriverResponse, Driver


class AssignCabsRequest(BaseModel):
    cab_id: int
    driver_id: Optional[int] = None
    time_slot_id: int
    slot_date: str


class DriverAvailabilityRequest(BaseModel):
    driver_id: int
    is_available: bool


class CabAvailabilityRequest(BaseModel):
    cab_id: int
    is_available: bool


class CabUpdateRequest(BaseModel):
    cab_id: int
    driver_id: Optional[int] = None
    is_active: Optional[bool] = None


class DriverUpdateRequest(BaseModel):
    driver_id: int
    is_active: bool


class TimeslotUpdateRequest(BaseModel):
    timeslot_id: int
    label: Optional[str] = None
    slot_time: Optional[str] = None


class CabSlotUpdateRequest(BaseModel):
    cab_slot_id: int
    driver_id: Optional[int] = None
    status: Optional[str] = None


router = APIRouter(prefix="/supervisor", tags=["supervisor"])


@router.get("/get_cabs")
async def get_cabs(
    slot_date: str,
    time_slot_id: int,
    db=Depends(get_db),
    current_supervisor=Depends(get_current_supervisor),
):
    """Get cab slots for the given date and time slot."""
    slots = await CabService.get_cab_slots_for_timeslot(
        slot_date, time_slot_id, db
    )
    return slots


@router.get("/seat_status")
async def seat_status(
    slot_date: str,
    time_slot_id: int,
    db=Depends(get_db),
    current_supervisor=Depends(get_current_supervisor),
):
    """Get seat fill counts: overall totals and per cab-slot breakdown."""
    slots = await CabService.get_cab_slots_for_timeslot(
        slot_date, time_slot_id, db
    )
    total_filled = sum(s.current_capacity for s in slots)
    total_seats = sum(s.max_capacity for s in slots)
    cab_slots = [
        {
            "cab_slot_id": s.id,
            "cab_id": s.cab_id,
            "current_capacity": s.current_capacity,
            "max_capacity": s.max_capacity,
        }
        for s in slots
    ]
    return {
        "total_filled": total_filled,
        "total_seats": total_seats,
        "cab_slots": cab_slots,
    }


@router.get("/cabs", response_model=List[CabResponse])
async def supervisor_list_cabs(
    db=Depends(get_db),
    current_supervisor=Depends(get_current_supervisor),
):
    """List all cabs (including inactive)."""
    cabs = await CabService.get_all_cabs(db, active_only=False)
    return [CabResponse.model_validate(c) for c in cabs]


@router.get("/drivers", response_model=List[DriverResponse])
async def supervisor_list_drivers(
    db=Depends(get_db),
    current_supervisor=Depends(get_current_supervisor),
):
    """List all drivers (including inactive)."""
    drivers = await UserService.list_drivers(db, active_only=False)
    return [DriverResponse.model_validate(d) for d in drivers]


@router.get("/timeslots", response_model=List[TimeSlotResponse])
async def supervisor_list_timeslots(
    db=Depends(get_db),
    current_supervisor=Depends(get_current_supervisor),
):
    """List all time slots (including inactive)."""
    slots = await CabService.get_all_timeslots(db, active_only=False)
    return [TimeSlotResponse.model_validate(ts) for ts in slots]


@router.get("/cab_slots", response_model=List[CabSlotResponse])
async def supervisor_get_cab_slots(
    slot_date: str,
    time_slot_id: int,
    db=Depends(get_db),
    current_supervisor=Depends(get_current_supervisor),
):
    """Get cab slots for a date and time slot (include inactive)."""
    slots = await CabService.get_cab_slots_for_timeslot(
        slot_date, time_slot_id, db, active_only=False
    )
    return [CabSlotResponse.model_validate(s) for s in slots]


@router.post("/assign_cabs")
async def assign_cabs(
    data: AssignCabsRequest,
    db=Depends(get_db),
    current_supervisor=Depends(get_current_supervisor),
):
    """Create or update a cab slot: assign cab and driver for the timeslot."""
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
    await CabService.notify_cab_assignment(cab_slot.id, db)
    return cab_slot


@router.put("/cab/update", response_model=CabResponse)
async def supervisor_update_cab(
    data: CabUpdateRequest,
    db=Depends(get_db),
    current_supervisor=Depends(get_current_supervisor),
):
    """Update cab driver assignment and/or status."""
    cab = await CabService.update_cab(
        data.cab_id,
        db,
        driver_id=data.driver_id,
        is_active=data.is_active,
    )
    if not cab:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cab not found",
        )
    return cab


@router.put("/driver/update", response_model=DriverResponse)
async def supervisor_update_driver(
    data: DriverUpdateRequest,
    db=Depends(get_db),
    current_supervisor=Depends(get_current_supervisor),
):
    """Enable/disable a driver."""
    ok = await UserService.set_driver_availability(
        data.driver_id, data.is_active, db
    )
    if not ok:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Driver not found",
        )
    driver = db.query(Driver).filter(Driver.id == data.driver_id).first()
    return DriverResponse.model_validate(driver)


@router.put("/timeslot/update", response_model=TimeSlotResponse)
async def supervisor_update_timeslot(
    data: TimeslotUpdateRequest,
    db=Depends(get_db),
    current_supervisor=Depends(get_current_supervisor),
):
    """Update timeslot label and/or time."""
    ts = await CabService.update_timeslot(
        data.timeslot_id,
        db,
        slot_time=data.slot_time,
        label=data.label,
    )
    if not ts:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Timeslot not found",
        )
    return ts


@router.put("/cab_slot/update", response_model=CabSlotResponse)
async def supervisor_update_cab_slot(
    data: CabSlotUpdateRequest,
    db=Depends(get_db),
    current_supervisor=Depends(get_current_supervisor),
):
    """Update cab slot driver and/or status."""
    slot = await CabService.update_cab_slot(
        data.cab_slot_id,
        db,
        driver_id=data.driver_id,
        status=data.status,
    )
    if not slot:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cab slot not found",
        )
    return CabSlotResponse.model_validate(slot)


@router.put("/availability/driver")
async def availability_driver(
    data: DriverAvailabilityRequest,
    db=Depends(get_db),
    current_supervisor=Depends(get_current_supervisor),
):
    """Set driver availability (is_active)."""
    ok = await UserService.set_driver_availability(
        data.driver_id, data.is_available, db
    )
    if not ok:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Driver not found",
        )
    return {"message": "Driver availability updated"}


@router.put("/availability/cab")
async def availability_cab(
    data: CabAvailabilityRequest,
    db=Depends(get_db),
    current_supervisor=Depends(get_current_supervisor),
):
    """Set cab availability (is_active)."""
    ok = await CabService.set_cab_availability(
        data.cab_id, data.is_available, db
    )
    if not ok:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cab not found",
        )
    return {"message": "Cab availability updated"}
