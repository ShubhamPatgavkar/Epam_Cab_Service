"""Booking API routes: flush (export CSV and delete all bookings)."""
from fastapi import APIRouter, Depends
from src.bookings.service import BookingService
from src.auth.dependencies import get_current_admin
from src.database import get_db

router = APIRouter(prefix="/booking", tags=["booking"])


@router.post("/flush")
async def flush(
    db=Depends(get_db),
    current_admin=Depends(get_current_admin),
):
    """Export all bookings to CSV (under BACKUP_DIR), then delete all booking rows."""
    path = BookingService.flush_and_export_csv(db)
    return {"message": "Bookings flushed and exported to CSV", "path": path}
