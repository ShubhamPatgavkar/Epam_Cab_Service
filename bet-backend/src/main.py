"""FastAPI application entry point for Cab Booking System MVP."""
import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.responses import HTMLResponse, RedirectResponse
from fastapi.middleware.cors import CORSMiddleware
from src.config import settings

# Swagger/OpenAPI: always on when enable_docs OR debug (for local testing)
_docs_enabled = settings.enable_docs or settings.debug
from src.auth.router import router as auth_router
from src.users.router import router as user_router
from src.bookings.router import router as bookings_router
from src.admin.router import router as admin_router
from src.supervisor.router import router as supervisor_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup: create database tables on first run (idempotent)."""
    from src.database import init_db
    init_db()
    yield


# Create FastAPI application
app = FastAPI(
    title=settings.app_name,
    description="EPAM Cab Booking System MVP - Manage cab bookings with email/password authentication",
    version=settings.app_version,
    debug=settings.debug,
    docs_url="/docs" if _docs_enabled else None,
    redoc_url="/redoc" if _docs_enabled else None,
    openapi_url="/openapi.json" if _docs_enabled else None,
    lifespan=lifespan,
)


# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers with versioning
app.include_router(auth_router, prefix=settings.api_v1_prefix)
app.include_router(user_router, prefix=settings.api_v1_prefix)
app.include_router(bookings_router, prefix=settings.api_v1_prefix)
app.include_router(admin_router, prefix=settings.api_v1_prefix)
app.include_router(supervisor_router, prefix=settings.api_v1_prefix)



@app.get("/swagger", include_in_schema=False)
async def swagger_redirect():
    """Redirect /swagger to Swagger UI at /docs."""
    return RedirectResponse(url="/docs")


@app.get("/health")
async def health_check():
    """Health check endpoint."""
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version
    }


@app.get("/api/v1/status")
async def api_status():
    """API status endpoint."""
    return {
        "message": f"{settings.app_name} is running",
        "version": settings.app_version,
        "debug": settings.debug
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "src.main:app",
        host=settings.server_host,
        port=settings.server_port,
        reload=settings.debug
    )
