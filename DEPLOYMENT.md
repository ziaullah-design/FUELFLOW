# FUELFLOW — Production Deployment & Operations Guide

## 1. Pre-Deployment Checklist
- **Mandatory Pre-Release Backup (Existing Production):** Before applying any new release or schema migration to an existing production database, create a verified backup in the **Developer Control Panel (`/dev.html` → Backup & Restore Center)** (or `server\scripts\backup-db.ps1`) and confirm an isolated restore test passes. See [BACKUP_AND_RECOVERY.md](BACKUP_AND_RECOVERY.md).
- Ensure PostgreSQL 15+ is running with a dedicated least-privilege database user (`fuelflow_user` — revoke `CREATEDB` in production after initial setup if desired).
- Configure `server/.env` from [server/.env.production.example](server/.env.production.example) with:
  - `NODE_ENV=production` and `APP_ENV=production`
  - Strong, unique 64+ character random secrets for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `DEV_JWT_ACCESS_SECRET`, and `DEV_JWT_REFRESH_SECRET` (wildcard `*` CORS and placeholder secrets are rejected at startup).
  - Exact HTTPS `CORS_ORIGIN` (e.g. `https://station.yourdomain.com`).
  - `BACKUP_ENCRYPTION_KEY` (stored safely off-server) and off-site S3/R2 configuration if enabled.
- Serve both the frontend and backend behind an HTTPS reverse proxy (Nginx / Caddy / Cloudflare) so `Secure` `HttpOnly` refresh cookies (`ff_refresh_token`, `ff_dev_refresh_token`) work properly.

---

## 2. Database Migration & Initial Seed
Inside `server/`:
```bash
npm ci --omit=dev
npx prisma generate
npx prisma migrate deploy
npm run prisma:seed
```
Create the first Station Admin and Developer Account (no hardcoded passwords):
```bash
# Station Admin
ADMIN_USERNAME=... ADMIN_FULL_NAME=... ADMIN_PASSWORD=... npm run admin:create

# Private Developer Account
DEV_USERNAME=... DEV_FULL_NAME=... DEV_EMAIL=... DEV_PASSWORD=... npm run dev-admin:create
```

---

## 3. Production Build & Start
### Backend (`server/`)
```bash
npm run typecheck
npm run build
npm start   # runs node dist/index.js
```

### Frontend (project root)
```bash
npm ci
npm run build
```
This outputs:
- `dist/index.html` — Petrol Pump Client Application (`/`)
- `dist/dev.html` — Private Developer Control Panel (`/dev.html`)

Configure your reverse proxy to proxy `/api/*` to `http://127.0.0.1:4000` and serve `dist/` as static files (ideally restricting `/dev.html` by IP allowlist or VPN in addition to developer authentication).

---

## 4. Health Checks & Monitoring
- **Liveness:** `GET /api/v1/health` -> `200 OK` (`status: "ok"`)
- **Readiness (DB Connectivity):** `GET /api/v1/health/ready` -> `200 OK` (`database: "connected"`, `latencyMs`) or `503 Service Unavailable` if PostgreSQL is unreachable.
- **Error Logs:** Unhandled `500` API errors are sanitized in HTTP responses and recorded in `SystemErrorLog` (viewable in the Private Developer Control Panel).

---

## 5. Backup & Restore Verification
- **Create Backup (`pg_dump`):**
  ```powershell
  powershell -ExecutionPolicy Bypass -File server\scripts\backup-db.ps1
  ```
- **Verify Restore into Isolated Test DB (`fuelflow_restore_test`):**
  ```powershell
  powershell -ExecutionPolicy Bypass -File server\scripts\verify-restore.ps1 -BackupFile server\backups\<file>.sql
  ```

---

## 6. Rollback Procedure
1. Take a fresh backup with `backup-db.ps1` before any release.
2. Stop the Node.js server process.
3. Restore the previous release artifact (`dist/` and `server/dist/`).
4. If a schema migration must be reverted, restore the pre-release PostgreSQL backup into a clean database and point `DATABASE_URL` to it (or apply a tested down-migration).
5. Restart `node dist/index.js` and verify `GET /api/v1/health/ready` returns `200 OK`.
