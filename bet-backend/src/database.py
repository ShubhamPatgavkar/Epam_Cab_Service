"""Database connection and setup."""
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
from src.config import settings

# Shared base for all ORM models (users, cabs, bookings)
Base = declarative_base()

# Create database engine (SQLite by default; works on any desktop)
engine = create_engine(
    settings.database_url,
    connect_args={"check_same_thread": False} if "sqlite" in settings.database_url else {}
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db():
    """Get database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """Create all tables if they do not exist. Safe to call on every startup."""
    from src import models  # noqa: F401  - register all models with Base.metadata
    Base.metadata.create_all(bind=engine)
