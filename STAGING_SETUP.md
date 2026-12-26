# FUELFLOW — Staging Environment Setup Guide

## 1. What Is Staging?
**Staging** is a private, online test copy of FUELFLOW where you and your team test new features, database updates, and bug fixes **before** they ever reach paying petrol pump clients.

- **Development (Local PC):** Where Antigravity builds new features on `feature/*` branches.
- **Staging (Online Test):** Runs code from the `staging` branch using its **own test database** and **own test URL**.
- **Production (Paying Clients):** Runs only approved code from `main` using the **live client database**.

> **Golden Rule:** Staging must **never** connect to the production database or use production passwords/secrets.

---

## 2. How Staging Is Separated

| Layer | Staging Configuration | Production Protection |
| :--- | :--- | :--- |
| **Frontend** | Built with `VITE_APP_ENV=staging` and `VITE_API_BASE_URL` pointing to the staging API. Shows a top **"STAGING ENVIRONMENT (TEST ONLY)"** banner. | Cannot talk to production API. |
| **Backend** | Runs Express with `APP_ENV=staging`, strict `CORS_ORIGIN` (staging URL only), and separate `JWT_*` & `DEV_JWT_*` secrets. | Startup fails if wildcard `*` CORS is used, secrets match/reuse placeholders, or `PRODUCTION_ORIGIN_GUARD` matches. |
| **Database** | Separate PostgreSQL database (`STAGING_DATABASE_URL`). | Staging migrations and `seedDemo.ts` only touch the staging DB; `seedDemo.ts` blocks itself whenever `NODE_ENV=production` or `APP_ENV=production` unless `ALLOW_DEMO_SEED=true` is explicitly set. |
| **Uploads & Backups** | Stored in `BACKUP_DIR` and `UPLOADS_DIR` configured separately for staging. | Never shares folders or buckets with production. |

---

## 3. Required Environment Variables

### Staging Frontend (`.env.staging.example`)
- `VITE_APP_ENV=staging`
- `VITE_BASE_PATH=/` *(or `/FUELFLOW/` if hosted on a subpath)*
- `VITE_API_BASE_URL=https://staging-api.your-domain.com/api/v1`

### Staging Backend (`server/.env.staging.example`)
- `NODE_ENV=production`
- `APP_ENV=staging`
- `PORT=4000`
- `CORS_ORIGIN=https://staging.your-domain.com`
- `PRODUCTION_ORIGIN_GUARD=app.your-domain.com` *(blocks startup if production URL is pasted by mistake)*
- `DATABASE_URL=<STAGING_POSTGRESQL_URL>`
- `BACKUP_DIR=./backups-staging`
- `UPLOADS_DIR=./uploads-staging`
- `JWT_ACCESS_SECRET` *(32+ random characters, unique to staging)*
- `JWT_REFRESH_SECRET` *(32+ random characters, unique to staging, distinct from access secret)*
- `DEV_JWT_ACCESS_SECRET` *(32+ random characters, distinct from client secrets)*
- `DEV_JWT_REFRESH_SECRET` *(32+ random characters, distinct from client & dev access secrets)*

---

## 4. Safe Staging Database Initialization (Synthetic Test Data Only)

### Safety Rules Before Running Any Seed Command
1. **`DATABASE_URL` must point exclusively to the isolated staging database.** Never use real client or production database credentials.
2. **How the demo seed safeguard works:** `seedDemo.ts` blocks itself whenever **either** `NODE_ENV=production` **or** `APP_ENV=production` (even if `APP_ENV=development` or `APP_ENV=staging` is set), unless `ALLOW_DEMO_SEED=true` is explicitly provided.
3. **`ALLOW_DEMO_SEED=true` is temporary** and strictly for inserting synthetic test data on staging.
4. **Remove the `ALLOW_DEMO_SEED` override immediately** after running the seed.

### Windows PowerShell Commands
```powershell
cd server
$env:DATABASE_URL="postgresql://fuelflow_staging_user:STAGING_PASSWORD@staging-db-host:5432/fuelflow_staging?sslmode=require"
npx prisma migrate deploy
npm run prisma:seed

$env:NODE_ENV="production"
$env:APP_ENV="staging"
$env:ALLOW_DEMO_SEED="true"
npm run prisma:seed-demo
Remove-Item Env:ALLOW_DEMO_SEED
```

### Windows Command Prompt (CMD) Alternative
```cmd
cd server
set DATABASE_URL=postgresql://fuelflow_staging_user:STAGING_PASSWORD@staging-db-host:5432/fuelflow_staging?sslmode=require
npx prisma migrate deploy
npm run prisma:seed

set NODE_ENV=production
set APP_ENV=staging
set ALLOW_DEMO_SEED=true
npm run prisma:seed-demo
set ALLOW_DEMO_SEED=
```

- `prisma:seed` creates baseline roles, permissions, and `STATION-01`.
- `prisma:seed-demo` adds synthetic test tanks, nozzles, shifts, and sample customers (it skips if tanks already exist).
- **Never** copy real paying client records into staging.

---

## 5. GitHub Secrets & Variables Needed After Purchasing Hosting
Once you purchase hosting for Staging (e.g., Render, Railway, or a VPS), add these in **GitHub → Settings → Secrets and variables → Actions** (inside a `staging` Environment):

**Variables (`vars`):**
- `STAGING_DEPLOY_ENABLED` = `true` *(leave unset/`false` until hosting is ready)*
- `STAGING_VITE_BASE_PATH` = `/`
- `STAGING_API_BASE_URL` = `https://staging-api.your-domain.com/api/v1`

**Secrets (`secrets` — add when connecting deploy step):**
- `STAGING_DATABASE_URL`
- `STAGING_DEPLOY_HOOK_URL` *(or `STAGING_SSH_HOST`, `STAGING_SSH_USER`, `STAGING_SSH_KEY` for VPS)*

---

## 6. How to Test Staging Safely
1. Open the Staging URL and confirm the yellow **"STAGING ENVIRONMENT (TEST ONLY)"** banner appears at the top.
2. Check both backend health endpoints:
   - `GET /api/v1/health` → confirm `"environment": "staging"` and `"nodeEnv": "production"`. *(Note: `"database": "configured"` here only means `DATABASE_URL` is set; it does not prove a live connection.)*
   - `GET /api/v1/health/ready` → executes a live `SELECT 1` database query and confirms `"status": "ready"`, `"database": "connected"`, and `"latencyMs"`.
3. Test login, sales, shifts, tank deliveries, reports, and the Private Developer Control Panel (`/dev.html`) using synthetic test accounts only.
4. Only after you are satisfied in Staging should you open/approve a Pull Request from `staging` → `main`.
