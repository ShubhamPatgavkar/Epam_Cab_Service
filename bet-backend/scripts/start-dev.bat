@echo off
setlocal
cd /d "%~dp0\.."

REM ---- Check uv ----
where uv >nul 2>nul || (
    echo [ERROR] uv not found. Install from https://astral.sh/uv
    exit /b 1
)

REM ---- Env file ----
if not exist .env if exist .env.example (
    echo [env] Creating .env from .env.example
    copy .env.example .env >nul
)

REM ---- Project setup ----
if not exist pyproject.toml (
    echo [uv] Initializing project...
    uv init
)

REM ---- Install deps ----
if exist uv.lock (
    echo [uv] Syncing from lockfile...
    uv sync
) else (
    echo [uv] Installing dependencies...
    uv add fastapi "uvicorn[standard]" gunicorn sqlalchemy ^
        pydantic pydantic-settings "python-jose[cryptography]" ^
        bcrypt alembic psycopg2-binary pymysql

    uv add --dev pytest pytest-asyncio pytest-cov black flake8 ^
        isort mypy pylint bandit pre-commit sphinx sphinx-rtd-theme
)

REM ---- Migrations ----
echo [alembic] Upgrading database...
uv run python -m alembic upgrade head
if errorlevel 1 (
    echo [ERROR] Alembic upgrade failed
    exit /b 1
)

REM ---- Run server ----
echo [uv] Starting backend (development, reload)...
uv run python -m uvicorn src.main:app --reload --host 0.0.0.0 --port 8000

pause
