# FUELFLOW — Multi-Client Onboarding & Security Overview

## 1. Multi-Client Architecture & Tenant Isolation
FUELFLOW supports multiple independent petrol station clients on a single deployment:
- **Station Scoping (`stationId`):** Every operational table (`Tank`, `Nozzle`, `Shift`, `Sale`, `Expense`, `CreditCustomer`, `Supplier`, `Employee`, `ShopProduct`, `AuditLog`, `User`) is scoped to `req.authUser.stationId`, derived strictly from the signed JWT and verified against the database on every request.
- **Cross-Station Guard:** `requireStationScope` and service-level `where: { stationId: authUser.stationId }` filters prevent cross-tenant reads or writes.
- **Developer vs. Client Isolation:** Client tokens (`JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET`) and Developer Control Panel tokens (`DEV_JWT_ACCESS_SECRET` / `DEV_JWT_REFRESH_SECRET`) are cryptographically separated and enforced to be distinct in `staging` and `production`.

---

## 2. Onboarding a New Petrol Station Client
1. Log in to the **Private Developer Control Panel (`/dev.html`)**.
2. Create the **Client Organization** (owner/business name, contact phone, city).
3. Use **Onboard New Station** (`POST /api/v1/dev/onboard-station`) to atomically create:
   - A new `Station` (`PKR` currency, unique `stationCode`)
   - Default `FuelProduct` records (`PETROL`, `DIESEL`) and `StationConfig`
   - Initial Station Admin `User`
   - `StationInstallation` + 30-day `TRIAL` `TenantSubscription`
4. Upgrade or assign `BASIC`, `STANDARD`, or `PREMIUM` plans as needed; `maxUsers` and module feature flags (`credit`, `pos`, `employees`, `suppliers`, `reports`) are enforced server-side.
5. If a tenant is suspended, both login and active operational API tokens are immediately blocked with `403 SUBSCRIPTION_SUSPENDED` (while `/station/subscription` and `/station/invoices*` remain reachable for renewal).

---

## 3. Pre-Launch Security Checklist
- **HTTP Hardening:** `helmet()` security headers, strict `CORS_ORIGIN` (no `*` in `staging`/`production`), `1mb` JSON body limit, and `express-rate-limit` (`10` failed logins / 15 min, `200` API reqs / min).
- **SQL & Archive Safety:** Parameterized Prisma queries only (no `$queryRawUnsafe`), ZIP/TAR path-traversal and symlink validation before archive extraction, and AES-256-GCM encrypted off-site backups.
- **Error Sanitization:** Stack traces and internal error details are withheld from `500` responses in `NODE_ENV=production` and logged safely to `SystemErrorLog`.
