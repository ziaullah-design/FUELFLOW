# FUELFLOW — Backup & Disaster Recovery Guide

## 1. What Gets Backed Up
Every backup created by FUELFLOW protects two separate, clearly named artifacts:
1. **PostgreSQL Database Dump:** `fuelflow_db_YYYYMMDD_HHMMSS.sql` (or `.sql.enc` when encrypted).
2. **Uploaded Business Files Archive:** `fuelflow_uploads_YYYYMMDD_HHMMSS.zip` (Windows) or `.tar.gz` (Linux/macOS), or `.enc` when encrypted — created whenever files exist in `UPLOADS_DIR`.

Every backup records its SHA-256 checksum, file size, storage provider, encryption status, and verification timestamp in the `BackupRecord` table.

---

## 2. Encryption & Off-Site Storage (S3 / Cloudflare R2 Ready)
FUELFLOW supports **AES-256-GCM encryption** and **S3-compatible off-site storage** (including Cloudflare R2):

- **Enable Encryption (Recommended):** Set `BACKUP_ENCRYPTION_KEY` (32+ random characters) in server environment variables. Backups are encrypted before upload and decrypted automatically during verification, download, and restore testing.
  > **CRITICAL — Off-Server Key Storage:** `BACKUP_ENCRYPTION_KEY` is never stored in PostgreSQL, Git, or the off-site bucket. Store a copy of `BACKUP_ENCRYPTION_KEY` in an off-server password manager or secret vault (e.g., 1Password, Bitwarden, or cloud KMS). If the application server disk is lost and you do not have `BACKUP_ENCRYPTION_KEY`, encrypted `.enc` backups in S3/R2 **cannot be decrypted**.
- **Enable Cloudflare R2 / S3 Off-Site Storage:**
  - `BACKUP_STORAGE_PROVIDER=R2` *(or `S3`)*
  - `BACKUP_S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com`
  - `BACKUP_S3_BUCKET=fuelflow-prod-backups`
  - `BACKUP_S3_REGION=auto`
  - `BACKUP_S3_ACCESS_KEY_ID=<secret>`
  - `BACKUP_S3_SECRET_ACCESS_KEY=<secret>`
- **Retention & Daily Automation:**
  - `BACKUP_RETENTION_DAYS=30` and `BACKUP_RETENTION_COUNT=15` (always keeps the newest verified backup).
  - `AUTO_BACKUP_ENABLED=true` and `AUTO_BACKUP_INTERVAL_HOURS=24` enables automatic daily backups + retention cleanup.

---

## 3. Safe Isolated Restore Testing
Never test a backup by restoring it over a live or staging database.

In the **Private Developer Control Panel (`/dev.html`) → Backup & Restore Center**, click **Test Restore (Isolated)** next to any verified backup:
1. Verifies the SHA-256 checksum and AES-256-GCM decryption.
2. Creates a **temporary database** (`fuelflow_restore_test_<timestamp>`).
3. Restores the SQL dump into that temporary database and queries `"Station"`, `"User"`, and `"Sale"` counts.
4. Extracts and counts uploaded business files (if present).
5. Automatically drops the temporary database and records **`PASSED`** or **`FAILED`** on that backup record.

---

## 4. Disaster Recovery Procedure (Emergency Restore)
1. **Create or verify a safety backup first** (built into the Developer Panel's `Restore` workflow).
2. **Database Restore:**
   - **Developer Panel:** Click **Restore**, verify the target filename, and type `RESTORE BACKUP`.
   - **Manual CLI (if panel is unavailable):** Decrypt `.sql.enc` if encrypted, then restore to a clean database:
     ```powershell
     psql -v ON_ERROR_STOP=1 -f fuelflow_db_YYYYMMDD_HHMMSS.sql $env:DATABASE_URL
     ```
3. **Uploaded Files Restore:** Extract `fuelflow_uploads_YYYYMMDD_HHMMSS.zip` (or `.tar.gz`) back into your server's `UPLOADS_DIR`.
4. **Verify Health:** Check `GET /api/v1/health/ready` returns `"status": "ready"` and `"database": "connected"`.
