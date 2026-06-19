#!/usr/bin/env python3
"""Add a single user to the database. Edit the values below and run from bet-backend: uv run python scripts/add_user.py"""
import os
import sys

_SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
_PROJECT_ROOT = os.path.dirname(_SCRIPT_DIR)
if _PROJECT_ROOT not in sys.path:
    sys.path.insert(0, _PROJECT_ROOT)

from src.database import SessionLocal
from src.users.models import User

# --- Hardcode your user here ---
EMAIL = "admin@epam.com"
NAME = "admin"
EMPLOYEE_ID = "0"  # or None
ROLE = "admin"  # employee | supervisor | admin
# ------------------------------

def main():
    db = SessionLocal()
    try:
        print(f"Adding admin: {EMAIL} (id={EMPLOYEE_ID}, role={ROLE})")
        existing = db.query(User).filter(User.email == EMAIL).first()
        if existing:
            print(f"User already exists: {EMAIL}")
            return
        user = User(
            email=EMAIL,
            name=NAME,
            employee_id=EMPLOYEE_ID or None,
            role=ROLE,
            is_active=True,
        )
        db.add(user)
        db.commit()
        print(f"Added user: {EMAIL} (id={user.id}, role={ROLE})")
    finally:
        db.close()

if __name__ == "__main__":
    main()
