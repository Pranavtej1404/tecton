# Tecton Turf — Box Cricket Booking Platform

## 1. Project Overview
**Tecton Turf** is a box cricket turf booking platform featuring a public guest booking flow (Home, The Turf, Book a Slot with temporary server-side slot locks, Booking Confirmation, and Manage Booking) and a protected Admin Operations portal (Overview Dashboard, Booking Management + Manual Bookings + CSV Export, Visual Slot Calendar with Block/Unblock protection, and Club Settings).

- **Operating Timezone:** `Asia/Kolkata` (`IST`, `+05:30`)
- **Slot Model:** Fixed 60-minute slots with consecutive multi-hour booking support
- **Booking Identity:** Unique human-readable Booking ID + registered 10-digit mobile number (masked on public responses)

---

## 2. Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, TypeScript, Vite 7, Tailwind CSS 3, React Router 7, TanStack Query 5, React Hook Form, Zod, Framer Motion, Lucide React |
| **Backend** | Python 3.12, FastAPI, Pydantic v2, Pydantic Settings, SQLAlchemy 2.0, Alembic, Argon2 (`argon2-cffi`), JWT (`PyJWT`), `psycopg` v3 |
| **Database** | PostgreSQL 16+ (authoritative for availability, advisory locking, and partial unique reservation constraints) |
| **Testing** | `pytest` + `httpx`, `vitest` + `@testing-library/react` |

---

## 3. Project Folder Structure

```text
tecton turf/
├── .gitignore
├── README.md
├── docs/
│   └── DEPLOYMENT.md
├── stitch_tecton_turf_box_cricket_platform/   # Preserved original Stitch design references
├── frontend/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── public/_redirects
│   ├── tailwind.config.ts
│   ├── tsconfig*.json
│   ├── vite.config.ts
│   ├── vitest.config.ts
│   └── src/
│       ├── App.tsx                             # Lazy-loaded routes + Auth guard
│       ├── components/                         # UI primitives, cricket visuals, booking & auth
│       ├── config/                             # Typed env & placeholder media manifest
│       ├── hooks/                              # TanStack Query auth hooks
│       ├── layouts/                            # PublicLayout & AdminLayout
│       ├── pages/{public,admin,dev}/           # 10 production pages + dev-only showcase
│       ├── schemas/                            # Zod schemas
│       ├── services/                           # Centralized apiClient, publicApi, adminApi
│       ├── styles/index.css
│       ├── test/                               # Vitest suite
│       ├── types/                              # TypeScript DTOs
│       └── utils/                              # Slot contiguous helpers & formatting
└── backend/
    ├── .env.example
    ├── alembic.ini
    ├── requirements.txt
    ├── alembic/versions/0001_initial_schema.py
    ├── app/
    │   ├── main.py                             # FastAPI factory, CORS, security headers, lifespan
    │   ├── cli.py                              # Admin seed CLI (python -m app.cli seed-admin)
    │   ├── api/{deps.py,router.py,routes/}     # Public & protected Admin REST endpoints
    │   ├── core/{config.py,database.py,security.py}
    │   ├── models/                             # SQLAlchemy 2.0 ORM models
    │   ├── schemas/                            # Pydantic request/response models
    │   ├── services/                           # Business rules, locking, audit logs
    │   └── utils/                              # IST time, phone masking, advisory locks
    └── tests/                                  # pytest suite + PostgreSQL concurrency test
```

---

## 4. Prerequisites (Windows PowerShell)

- **Node.js** 20+ and `npm`
- **Python** 3.12+
- **PostgreSQL** 16+ (local Windows installation or Docker Desktop)

---

## 5. Environment Variable Setup

### Backend (`backend\.env`)
```powershell
cd backend
Copy-Item .env.example .env
```
Key variables in `backend\.env`:
- `APP_ENV`: `development` or `production`
- `DEBUG`: `true` (dev) / `false` (required in production)
- `BACKEND_CORS_ORIGINS`: comma-separated allowed frontend origins (e.g. `http://localhost:5173`)
- `DATABASE_URL`: `postgresql+psycopg://postgres:YOUR_PASSWORD@localhost:5432/tecton_turf`
- `ADMIN_JWT_SECRET`: strong random secret (`>= 32` characters required in production)
- `APP_TIMEZONE`: `Asia/Kolkata`

### Frontend (`frontend\.env`)
```powershell
cd frontend
Copy-Item .env.example .env
```
Key variables in `frontend\.env`:
- `VITE_API_BASE_URL`: `/api/v1` (dev proxy) or `https://api.yourdomain.com/api/v1`
- `VITE_BACKEND_PROXY_TARGET`: `http://127.0.0.1:8000` (used only by Vite dev server)

---

## 6. PostgreSQL Setup

Recommended database names:
- Development: `tecton_turf`
- Isolated Test DB: `tecton_turf_test`

### Option A — Docker Desktop (PowerShell)
```powershell
docker run --name tecton-turf-postgres `
  -e POSTGRES_USER=postgres `
  -e POSTGRES_PASSWORD=postgres `
  -e POSTGRES_DB=tecton_turf `
  -p 5432:5432 `
  -d postgres:16
```

### Option B — Native Windows PostgreSQL
Create `tecton_turf` in `psql` or pgAdmin:
```sql
CREATE DATABASE tecton_turf;
CREATE DATABASE tecton_turf_test;
```

---

## 7. Backend Installation & Startup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- Health check: `http://127.0.0.1:8000/api/v1/health`
- Database health check: `http://127.0.0.1:8000/api/v1/health/db`
- Dev Swagger UI: `http://127.0.0.1:8000/docs` (disabled automatically when `APP_ENV=production`)

---

## 8. Frontend Installation & Startup

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

- Frontend URL: `http://localhost:5173`

---

## 9. Alembic Migration Commands

```powershell
cd backend
.\.venv\Scripts\Activate.ps1

# Check current migration status
alembic current

# Apply all migrations
alembic upgrade head

# Preview SQL without executing
alembic upgrade head --sql

# Roll back one revision (use carefully)
alembic downgrade -1
```

---

## 10. Admin Account Setup

No public admin registration exists. Create an admin user via the CLI:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m app.cli seed-admin --username admin --email admin@tecton.local
```
*(Prompts securely for a password of at least 8 characters. In `APP_ENV=production`, requires explicit `--allow-production` flag and never seeds fake bookings.)*

---

## 11. Automated Test Commands

### Frontend
```powershell
cd frontend
npm run typecheck
npm test
npm run build
```

### Backend (Isolated Unit & API Suite)
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
pytest -v
```

### Backend (Live PostgreSQL Migration & Concurrency Test)
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
$env:POSTGRES_TEST_URL="postgresql+psycopg://postgres:postgres@localhost:5432/tecton_turf_test"
pytest -v tests\test_postgres_concurrency.py
```

---

## 12. Production Build Commands

```powershell
# Frontend static bundle -> frontend/dist/
cd frontend
npm run build

# Backend production server (run behind reverse proxy with TLS)
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --host 0.0.0.0 --port 8000 --proxy-headers --workers 2
```

---

## 13. Deployment Architecture Overview
See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for full reverse-proxy configuration, SPA fallback rules, managed PostgreSQL options, trade-offs, and production checklist.

---

## 14. Database Backup & Migration Guidance
- Take a logical backup before every migration (`pg_dump -Fc -U postgres -d tecton_turf -f tecton_turf_backup.dump`).
- Never use destructive database resets in production; always create reversible Alembic revisions (`alembic revision --autogenerate -m "..."`), review generated SQL (`alembic upgrade head --sql`), and apply with `alembic upgrade head`.

---

## 15. Troubleshooting Common Errors

| Symptom | Cause | Fix |
|---|---|---|
| `/api/v1/health/db` returns `503` | PostgreSQL service/container stopped or wrong `DATABASE_URL` | Start PostgreSQL / Docker Desktop and verify credentials in `backend\.env` |
| `ValueError: ADMIN_JWT_SECRET must be...` on boot | `APP_ENV=production` with default placeholder secret | Set a >=32-character random hex secret in `ADMIN_JWT_SECRET` |
| Admin `/admin/dashboard` redirects to `/admin/login` | Missing/expired `tecton_admin_session` cookie or CORS mismatch | Ensure `BACKEND_CORS_ORIGINS` matches frontend origin exactly and `credentials: 'include'` is active |
| `409 Conflict` when blocking slot | Slot holds an active confirmed booking or guest checkout lock | Inspect slot booking in `/admin/calendar`; cancel explicitly before blocking |
| Refreshing `/book` or `/admin/dashboard` in prod gives `404` | Static server missing SPA fallback | Route unknown paths to `/index.html` (see `frontend/public/_redirects` & `docs/DEPLOYMENT.md`) |
