# FUELFLOW — Project Context & Architecture

## 1. Project Vision

**FUELFLOW** is a commercial Petrol Pump Management System built for a real petrol station client in Pakistan. It digitizes daily station operations—fuel meter readings, tank inventory, shift cash reconciliation, expenses, customer credit ledgers, supplier deliveries, and financial reporting—into a clean, auditable SaaS-grade web application.

### Initial Business Scope
- **Deployment Scope:** Initially a single petrol station (`Single Station`).
- **Currency:** Pakistani Rupee (`PKR`).
- **Fuel Types:** `Petrol` and `Diesel`.
- **Meter Input:** Manual opening and closing meter readings per nozzle.

---

## 2. User Roles & Access Control

| Role | Intended Responsibilities |
| :--- | :--- |
| **Admin** | Full system access: station configuration, user & role management, employee management, pricing, inventory, shifts, credit, suppliers, reports, audit logs, and factory/data controls. |
| **Manager** | Operational oversight: nozzle pricing/status, fuel deliveries & stock adjustments, shift review/reconciliation, expenses, customer credit, suppliers, and reports. |
| **Cashier** | Frontline operations: opening/closing assigned shifts, recording manual meter readings, recording shift expenses, and logging cash/credit collections. Restricted from modifying fuel prices, tank deliveries, or system settings. |

> **Security Requirement:** Production must enforce real authentication (hashed passwords, secure sessions/tokens) and server-side role-based access control (RBAC). The current demo role switcher is strictly for local UI prototyping.

---

## 3. Required Client Modules

1. **Dashboard** — Real-time station KPIs (sales, litres sold, tank levels, open shift status, credit receivables, low-stock alerts, quick actions, and visual charts).
2. **Nozzle Management** — Dispenser/nozzle configuration, linked underground tank, fuel type, current meter reading, price per litre (PKR), and operational status (`Active` / `Maintenance`).
3. **Daily Sales** — Manual meter reading entry per nozzle and active shift, test litres deduction, cash vs. credit sale allocation, and reading history.
4. **Fuel Inventory** — Underground tank stock levels, capacity & low-stock thresholds, bulk tanker deliveries, and stock adjustments.
5. **Shift Management** — Shift lifecycle (`Morning`, `Evening`, `Night`), opening cash drawer, closing cash count, and shift-end cash reconciliation.
6. **Expense Management** — Categorized station expenses (`Utilities`, `Maintenance`, `Salary`, `Transport`, `Other`) linked to shifts and cash flow.
7. **Customer Credit Ledger** — Fleet/corporate credit accounts, credit limits, fuel credit purchases, incoming credit payments, and full transaction ledger.
8. **Supplier Management** — Oil marketing company (OMC) suppliers (e.g., PSO, Total Parco), delivery tracking, and accounts payable.
9. **Reports & CSV Export** — Sales, expense, shift reconciliation, stock movement, and credit summaries with CSV export and charts.
10. **Employee Management** — Staff directory, designations, shift assignments, and salary/advance tracking.
11. **User Roles & Permissions** — Real user accounts, authentication, and granular RBAC enforcement.
12. **Settings** — Station profile, currency/tax/receipt preferences, and controlled system administration.

---

## 4. Core Business Logic & Financial Rules

All financial and stock calculations must strictly follow these rules:

- **Litres Sold:**
  `litres_sold = closing_meter - opening_meter - test_litres` (where `test_litres >= 0` and `closing_meter >= opening_meter`).
- **Sale Amount:**
  `sale_amount = litres_sold * sale_price_per_litre`.
- **Tank Stock:**
  `stock = opening_stock + purchases + adjustments - sales`.
- **Expected Shift Cash:**
  `expected_cash = opening_cash + cash_sales + cash_collections - cash_expenses`.
- **Credit Separation:**
  - Credit sales **must not** be counted as cash receipts in shift cash reconciliation.
  - Customer credit collections **must** be recorded separately as `Payment Received` transactions and reduce the customer's outstanding balance.
- **Audit Trail:**
  - Every financial, pricing, stock, shift, or credit mutation must record an immutable audit trail entry (who, what, when, previous value, new value).

---

## 5. Private Developer Control Panel (Developer-Only)

A **separate, private Developer Control Panel**—completely inaccessible to the petrol pump client—is required for ongoing maintenance and multi-client operations:

- **Client Management** — Provision, suspend, or configure client station instances.
- **Software Version Management** — Track deployed frontend/backend versions per client.
- **System Health Monitoring** — Uptime, API latency, database connectivity, and resource metrics.
- **Error Logs** — Centralized frontend/backend error capture and inspection.
- **Backup Management** — Automated/manual PostgreSQL backups and restore verification.
- **Updates & Deployment** — Controlled rollout of releases and schema migrations.
- **Feature Configuration** — Per-client feature flags and module toggles.
- **Client Support** — Support diagnostics and maintenance utilities.

---

## 6. Technology Stack & Architecture

### Current Frontend
- **Framework:** React + TypeScript
- **Bundler:** Vite 8
- **Styling:** Tailwind CSS v4 (`@tailwindcss/postcss`, `@import "tailwindcss"`, `@theme`)
- **Icons:** `lucide-react`
- **Current Persistence:** Browser `localStorage` via `src/hooks/useFuelFlowStore.ts`, backed by pure validated domain logic in `src/utils/fuelFlowEngine.ts` and `src/utils/calculations.ts`, seeded from `src/data/initialData.ts`.
- **Automated Tests:** Node built-in test runner (`tests/fuelFlowEngine.test.ts` via `npm test`).

### Target Production Architecture
- **Frontend:** Modular React + TypeScript SPA communicating with a versioned REST/JSON API.
- **Backend:** Node.js API (modular controllers/services, validation, RBAC middleware, audit logging).
- **Database:** PostgreSQL with relational integrity, ACID transactions for financial/stock updates, and automated backups.
- **Developer Control Panel:** Isolated admin/ops surface with separate developer authentication and endpoints.

---

## 7. Design & Engineering Standards

- **Visual Design:** Commercial SaaS dashboard with a navy sidebar (`#0B132B`), clean white/gray-50 workspace, blue primary accents, responsive grid layout, Lucide icons, and charts.
- **Engineering Rules:**
  - Preserve existing working code; never rebuild unnecessarily.
  - Maintain a modular, maintainable architecture.
  - Never ship fake backend functionality in production.
  - Never claim a feature works unless verified end-to-end.
  - Protect customer financial data and test all critical calculations.
