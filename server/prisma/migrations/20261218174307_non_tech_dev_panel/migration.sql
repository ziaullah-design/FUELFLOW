-- CreateEnum
CREATE TYPE "ClientRequestCategory" AS ENUM ('FEATURE', 'SUPPORT', 'BUG');

-- CreateEnum
CREATE TYPE "ClientRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'IN_PROGRESS', 'COMPLETED', 'REJECTED');

-- AlterTable
ALTER TABLE "BackupRecord" ADD COLUMN     "checksumSha256" TEXT,
ADD COLUMN     "fileName" TEXT,
ADD COLUMN     "includesFiles" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "StationConfig" (
    "id" TEXT NOT NULL,
    "stationId" TEXT NOT NULL,
    "customExpenseCategories" JSONB NOT NULL DEFAULT '[]',
    "employeeProfileFields" JSONB NOT NULL DEFAULT '{"showCnic":true,"requireCnic":false,"showShiftPreference":true}',
    "reportOptions" JSONB NOT NULL DEFAULT '{"allowCsvExport":true,"includeAuditSummary":true,"defaultCurrencyLabel":"PKR"}',
    "businessSettings" JSONB NOT NULL DEFAULT '{"lowStockAlertDefault":3000,"receiptFooter":"Thank you for fueling with FUELFLOW"}',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StationConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClientRequest" (
    "id" TEXT NOT NULL,
    "stationId" TEXT NOT NULL,
    "submittedByUserId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" "ClientRequestCategory" NOT NULL DEFAULT 'FEATURE',
    "description" TEXT NOT NULL,
    "status" "ClientRequestStatus" NOT NULL DEFAULT 'PENDING',
    "developerNotes" TEXT,
    "implementedVersion" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClientRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StationConfig_stationId_key" ON "StationConfig"("stationId");

-- CreateIndex
CREATE INDEX "ClientRequest_stationId_status_idx" ON "ClientRequest"("stationId", "status");

-- CreateIndex
CREATE INDEX "ClientRequest_createdAt_idx" ON "ClientRequest"("createdAt");

-- AddForeignKey
ALTER TABLE "StationConfig" ADD CONSTRAINT "StationConfig_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientRequest" ADD CONSTRAINT "ClientRequest_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientRequest" ADD CONSTRAINT "ClientRequest_submittedByUserId_fkey" FOREIGN KEY ("submittedByUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
