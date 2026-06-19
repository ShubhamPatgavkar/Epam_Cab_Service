@echo off
setlocal
cd /d "%~dp0\.."

where uv >nul 2>nul || (
    echo [ERROR] uv not found. Install from https://astral.sh/uv
    exit /b 1
)

if not exist .env if exist .env.example (
    echo [env] Creating .env from .env.example
    copy .env.example .env >nul
)

if exist pyproject.toml if exist uv.lock (
    echo [uv] Syncing from lockfile (production only)...
    uv sync --no-dev
    goto run
)
echo [uv] Installing production dependencies...
if not exist pyproject.toml uv init
uv add fastapi "uvicorn[standard]" gunicorn sqlalchemy pydantic pydantic-settings "python-jose[cryptography]" bcrypt alembic psycopg2-binary pymysql

:run
echo [alembic] Upgrading database...
".venv\Scripts\python.exe" -m alembic upgrade head
if errorlevel 1 (
    echo [ERROR] Alembic upgrade failed
    exit /b 1
)
echo [uv] Starting backend (production, gunicorn)...
".venv\Scripts\python.exe" -m gunicorn src.main:app -w 4 -k uvicorn.workers.UvicornWorker --bind 0.0.0.0:8000

pause
