"""User dependencies."""
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer

security = HTTPBearer()


def get_current_user(credentials=Depends(security)):
    """Get current authenticated user."""
    # Implement user verification logic here
    pass


def get_current_admin(user=Depends(get_current_user)):
    """Get current admin user."""
    if user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )
    return user


def get_current_supervisor(user=Depends(get_current_user)):
    """Get current supervisor user."""
    if user.role != "supervisor":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Supervisor access required"
        )
    return user

def generate_ticket_number(direction: str, slot_date: str, slot_time: str, cab_number: str, employee_id: int) : 
    if direction == "metro_to_office" :
        dir = "MTO"
    else : 
        dir = "OTM"
    return f"EPM{dir}{slot_date}{slot_time}{cab_number}{employee_id}"