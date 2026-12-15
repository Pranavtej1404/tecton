# Tecton Turf — Deployment Architecture & Production Guide

This guide outlines production-ready deployment patterns for **Tecton Turf** without locking into a single paid provider.

---

## 1. Recommended Architecture

```text
Browser (HTTPS)
   │
   ▼
Reverse Proxy / CDN (Nginx, Caddy, or Managed Edge)
   ├── /*                ──▶ Frontend Static Assets (frontend/dist/, SPA fallback -> /index.html)
   └── /api/v1/*         ──▶ FastAPI + Uvicorn (--proxy-headers)
                                │
                                
                                ▼
                         PostgreSQL 16+ (Managed or Private Instance)
```

### Why this topology fits Tecton Turf
- **Same-origin cookie security:** Serving the frontend and `/api/v1` under the same domain (`https://tectonturf.example`) keeps the HTTP-only `tecton_admin_session` cookie `SameSite=Lax` + `Secure` without third-party cookie issues.
- **Authoritative PostgreSQL:** A single PostgreSQL primary handles `pg_advisory_xact_lock` and partial unique constraints cleanly with zero need for Redis or a separate task queue in v1.

---

## 2. Hosting Options & Trade-Offs

| Option | Pros | Trade-Offs |
|---|---|---|
| **Single VPS + Docker Compose + Caddy/Nginx** (e.g., Hetzner / DigitalOcean / AWS Lightsail) | Predictable flat cost, same-origin proxy, automatic HTTPS via Caddy, direct `pg_dump` backups | Requires OS updates, firewall (`ufw`), and backup cron management |
| **Managed PaaS + Managed Postgres** (e.g., Render / Railway / Fly.io + Vercel/Cloudflare Pages) | Zero server patching, built-in TLS, automated DB backups | If frontend and API live on different domains, cross-site cookies require `SameSite=None; Secure` or a reverse-proxy rewrite |
| **Cloud Containers** (AWS ECS/App Runner, GCP Cloud Run + Cloud SQL) | High scalability and IAM integration | Higher baseline cost and VPC/connector setup overhead |

---

## 3. Production Environment Checklist

### Backend (`backend/.env` or platform secrets)
```env
APP_ENV=production
DEBUG=false
API_V1_PREFIX=/api/v1
APP_TIMEZONE=Asia/Kolkata
BACKEND_CORS_ORIGINS=https://your-domain.example
DATABASE_URL=postgresql+psycopg://app_user:STRONG_PASSWORD@db-host:5432/tecton_turf?sslmode=require
ADMIN_JWT_SECRET=REPLACE_WITH_64_CHAR_RANDOM_HEX
ADMIN_JWT_EXPIRE_MINUTES=480
```
- `app.main:create_app()` automatically enforces `validate_production_safety()` on startup: it fails fast if `DEBUG=true`, `ADMIN_JWT_SECRET` is weak/default, or `DATABASE_URL` contains placeholder text.
- OpenAPI `/docs` and `/redoc` are automatically disabled when `APP_ENV=production`.
- Ensure TLS terminates at the proxy so `Secure` cookies work over HTTPS.

### Frontend (`frontend/.env.production`)
```env
VITE_APP_NAME=Tecton Turf
VITE_API_BASE_URL=/api/v1
```
*(Or set `VITE_API_BASE_URL=https://api.your-domain.example/api/v1` if hosted on a separate subdomain.)*

---

## 4. Nginx SPA Fallback & API Reverse Proxy Example

```nginx
server {
    listen 443 ssl http2;
    server_name your-domain.example;

    root /var/www/tecton-turf/dist;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```
Static hosts such as Netlify or Cloudflare Pages can also use the included [frontend/public/_redirects](../frontend/public/_redirects) file (`/* /index.html 200`), while Vercel uses [frontend/vercel.json](../frontend/vercel.json) to rewrite SPA routes to `/index.html`.

### Vercel + Render + Supabase Split Deployment Checklist
- **Render (`backend`):**
  - Set `BACKEND_CORS_ORIGINS=https://turf.thetectongroup.com` (comma-separated without trailing slashes, though trailing slashes are normalized automatically).
  - Optionally set `BACKEND_CORS_ORIGIN_REGEX=https://.*\.vercel\.app` if you also want Vercel preview deployments to connect.
  - Set `ADMIN_JWT_SECRET` to a 64-character random hex string (never leave a placeholder).
  - Set `UPI_ID` (or configure it in `backend/app/core/config.py`) and `UPI_PAYEE_NAME` for 20% UPI advance collection (`DEFAULT_HOURLY_RATE_INR` and `DEFAULT_ADVANCE_PERCENT` set the DB defaults, editable later in Admin Settings).
  - Set `RESEND_API_KEY` (from `https://resend.com`), `EMAIL_FROM` (e.g. `Tecton Turf <noreply@alerts.thetectongroup.com>` once your GoDaddy DNS is verified in Resend, or `Tecton Turf <onboarding@resend.dev>` for owner-only testing), `FRONTEND_PUBLIC_URL=https://turf.thetectongroup.com`, and optionally `ADMIN_NOTIFICATION_EMAILS` (leave blank to email all active admin users in Supabase).
  - Run `alembic upgrade head` and `python -m app.cli seed-admin --allow-production` against Supabase when initializing a fresh database.
  - Note: in `APP_ENV=production`, admin login sets `SameSite=None; Secure` cookies **and** returns a signed Bearer `access_token` so cross-origin admin sessions work even when browsers restrict third-party cookies.
- **Vercel (`frontend`):**
  - Root Directory: `frontend`
  - Set `VITE_API_BASE_URL=https://tectonbackend.onrender.com/api/v1` (origin-only `https://tectonbackend.onrender.com` is also normalized automatically to `/api/v1`).

---

## 5. Safe Database Migration & Backup Procedure

1. **Pre-deploy backup:**
   ```bash
   pg_dump -Fc -h "$DB_HOST" -U "$DB_USER" -d tecton_turf -f "backup_$(date +%F_%H%M).dump"
   ```
2. **Dry-run SQL inspection:**
   ```powershell
   alembic upgrade head --sql
   ```
3. **Apply migration:**
   ```powershell
   alembic upgrade head
   ```
4. **Verify health:**
   - `GET /api/v1/health` -> `200 OK`
   - `GET /api/v1/health/db` -> `200 OK`
5. **Rollback if needed:**
   ```powershell
   alembic downgrade -1
   # Or restore logical backup via pg_restore
   ```

---

## 6. Pre-Launch Content & Asset Replacement
Before opening to public bookings:
1. Replace placeholder images in `frontend/src/config/media.ts` with final venue photographs (local `frontend/src/assets/` or object storage).
2. Sign in to `/admin/settings` and configure real venue address, contact number, operating hours, operating days, cancellation cutoff, and lock duration.
3. Update `surface_spec`, `turf_dimensions`, and `facility_notes` in `app_settings` (or admin settings once exposed).
