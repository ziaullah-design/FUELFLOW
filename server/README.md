# FUELFLOW Backend Server (`/server`)

Node.js + TypeScript + Express + PostgreSQL + Prisma ORM backend foundation for **FUELFLOW**.

## Folder Structure

```text
server/
  prisma/
    schema.prisma          # PostgreSQL schema (multi-station ready)
  src/
    config/
      env.ts               # Zod-validated environment configuration
    middleware/
      errorHandler.ts      # Centralized AppError, ZodError, and 404 handlers
      validate.ts          # Zod request validation middleware
    routes/
      health.ts            # GET /api/v1/health
      index.ts             # /api/v1 router
    app.ts                 # Express app factory
    index.ts               # Server entrypoint
  .env.example             # Environment variable template (no real secrets)
  package.json
  tsconfig.json
```

## Local Setup & PostgreSQL Requirements

1. **Install PostgreSQL (15+ recommended):**
   Create a local database and user (do not use default superuser credentials in production):
   ```sql
   CREATE USER fuelflow_user WITH PASSWORD 'your_strong_local_password';
   CREATE DATABASE fuelflow OWNER fuelflow_user;
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env` inside `server/` and fill in your local `DATABASE_URL` and secrets:
   ```bash
   cp .env.example .env
   ```
   `.env` and `.env.*` are excluded from Git via the root `.gitignore`.
3. **Install dependencies:**
   ```bash
   cd server
   npm install
   ```
4. **Validate Prisma schema & generate client (when ready for DB phase):**
   ```bash
   npm run prisma:validate
   npm run prisma:generate
   ```
5. **Run in development or production:**
   ```bash
   npm run dev        # tsx watch src/index.ts
   npm run typecheck  # tsc --noEmit
   npm run build      # compiles TypeScript to dist/
   npm start          # runs node dist/index.js
   ```
