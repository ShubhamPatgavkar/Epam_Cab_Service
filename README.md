# EpamCab — Production Stack

A full-stack cab booking application with a **FastAPI** backend, **Next.js** frontend, **PostgreSQL** database, and **Nginx** reverse proxy — all orchestrated with Docker Compose.

---

## Architecture

```
Browser
   │
   ▼
Nginx :80          ← reverse proxy (deploy/nginx/default.conf)
   ├── /api/       → bet-backend :8000   (FastAPI + Gunicorn/Uvicorn)
   ├── /docs       → bet-backend :8000   (Swagger UI)
   ├── /health     → bet-backend :8000
   └── /           → bet-frontend :3000  (Next.js standalone)
                          │
                          ▼
                     PostgreSQL :5432  (bet-db)
```

---

## Services

| Service | Image / Build | Port (internal) | Description |
|---|---|---|---|
| `db` | `postgres:16-alpine` | 5432 | PostgreSQL database |
| `backend` | `./bet-backend` | 8000 | FastAPI REST API |
| `frontend` | `./bet-frontend` | 3000 | Next.js SSR frontend |
| `nginx` | `nginx:1.27-alpine` | **80** (public) | Reverse proxy |

---

## Project Structure

```
prod/
├── docker-compose.yml          # Orchestrates all services
├── bet-backend/                # Python FastAPI backend
│   ├── src/
│   │   ├── main.py             # App entrypoint
│   │   ├── models.py           # SQLAlchemy models
│   │   ├── database.py         # DB session setup
│   │   ├── auth/               # JWT authentication
│   │   ├── users/              # User management
│   │   ├── bookings/           # Booking logic
│   │   ├── cabs/               # Cab management
│   │   ├── admin/              # Admin routes
│   │   ├── supervisor/         # Supervisor routes
│   │   └── notifications/      # Notification system
│   ├── alembic/                # Database migrations
│   ├── Dockerfile
│   ├── pyproject.toml          # Dependencies (uv)
│   └── .env                    # Environment variables
├── bet-frontend/               # Next.js frontend
│   ├── src/                    # Source code
│   ├── app/                    # Next.js App Router
│   ├── components/             # Shared UI components
│   ├── hooks/                  # Custom React hooks
│   ├── lib/                    # Utilities
│   ├── Dockerfile
│   └── package.json
└── deploy/
    └── nginx/
        └── default.conf        # Nginx reverse proxy config
```

---

## Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop) (with Docker Compose v2)

---

## Getting Started

### 1. Clone and navigate

```bash
git clone <repo-url>
cd prod
```

### 2. Configure environment

The backend reads from `bet-backend/.env`. The default config works out of the box with Docker Compose:

```env
DATABASE_URL=postgresql+psycopg2://bet_user:bet_password@db:5432/bet_db
SERVER_HOST=0.0.0.0
SERVER_PORT=8000
ENABLE_DOCS=false
```

To enable Swagger UI, set `ENABLE_DOCS=true`.

### 3. Build and run

```bash
docker compose up --build
```

The stack starts in this order: `db` (healthy) → `backend` → `frontend` → `nginx`

### 4. Access the app

| URL | Description |
|---|---|
| `http://localhost` | Frontend (Next.js) |
| `http://localhost/api/` | Backend REST API |
| `http://localhost/docs` | Swagger UI (if `ENABLE_DOCS=true`) |
| `http://localhost/health` | Health check endpoint |

---

## Useful Commands

```bash
# Start in detached mode
docker compose up -d --build

# View logs for a specific service
docker compose logs -f backend

# Stop all services
docker compose down

# Stop and remove volumes (resets database)
docker compose down -v

# Run database migrations manually
docker compose exec backend alembic upgrade head

# Open a shell in the backend container
docker compose exec backend bash
```

---

## Backend Details

- **Framework:** FastAPI with Gunicorn + Uvicorn workers
- **ORM:** SQLAlchemy 2.0
- **Migrations:** Alembic (auto-runs on container start)
- **Auth:** JWT via `python-jose`
- **Package manager:** `uv`
- **Python:** 3.13

## Frontend Details

- **Framework:** Next.js 14+ (App Router, standalone output)
- **UI Library:** EPAM UUI (`@epam/uui`)
- **Package manager:** pnpm 10
- **Node:** 22
- **API proxy:** `/api/` requests are proxied to the backend via Nginx
