-- CreateEnum
CREATE TYPE "BillingCycle" AS ENUM ('MONTHLY', 'QUARTERLY', 'YEARLY');

-- CreateEnum
CREATE TYPE "BillingEmailStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');

-- AlterEnum
ALTER TYPE "InvoiceStatus" ADD VALUE 'OVERDUE';

-- DropForeignKey
ALTER TABLE "SubscriptionInvoice" DROP CONSTRAINT "SubscriptionInvoice_installationId_fkey";

-- AlterTable
ALTER TABLE "SubscriptionInvoice" ADD COLUMN     "archivedClientName" TEXT,
ADD COLUMN     "archivedStationCode" TEXT,
ADD COLUMN     "billingPeriodEnd" TIMESTAMP(3),
ADD COLUMN     "billingPeriodStart" TIMESTAMP(3),
ADD COLUMN     "creditAdjustmentPkr" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "emailError" TEXT,
ADD COLUMN     "emailSentAt" TIMESTAMP(3),
ADD COLUMN     "emailStatus" "BillingEmailStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "issueDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "lastReminderAt" TIMESTAMP(3),
ADD COLUMN     "paymentMethod" "SubPaymentMethod",
ADD COLUMN     "paymentReference" TEXT,
ADD COLUMN     "voidReason" TEXT,
ALTER COLUMN "installationId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "TenantSubscription" ADD COLUMN     "billingCycle" "BillingCycle" NOT NULL DEFAULT 'MONTHLY',
ADD COLUMN     "billingDay" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "customMonthlyPricePkr" DECIMAL(14,2),
ADD COLUMN     "dueDays" INTEGER NOT NULL DEFAULT 7,
ADD COLUMN     "nextBillingDate" TIMESTAMP(3),
ADD COLUMN     "reminderDaysAfter" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "reminderDaysBefore" INTEGER NOT NULL DEFAULT 3;

-- CreateTable
CREATE TABLE "BillingSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "autoGenerateEnabled" BOOLEAN NOT NULL DEFAULT true,
    "defaultDueDays" INTEGER NOT NULL DEFAULT 7,
    "reminderDaysBefore" INTEGER NOT NULL DEFAULT 3,
    "reminderDaysAfter" INTEGER NOT NULL DEFAULT 3,
    "paymentInstructions" TEXT NOT NULL DEFAULT 'Please pay via Bank Transfer, JazzCash, or EasyPaisa and submit your reference number in the Billing section.',
    "supportEmail" TEXT,
    "supportPhone" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SubscriptionInvoice_status_dueDate_idx" ON "SubscriptionInvoice"("status", "dueDate");

-- CreateIndex
CREATE INDEX "TenantSubscription_status_nextBillingDate_idx" ON "TenantSubscription"("status", "nextBillingDate");

-- AddForeignKey
ALTER TABLE "SubscriptionInvoice" ADD CONSTRAINT "SubscriptionInvoice_installationId_fkey" FOREIGN KEY ("installationId") REFERENCES "StationInstallation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Safely void older duplicate non-VOID invoices for the same installation & month before indexing
WITH ranked AS (
  SELECT "id",
         ROW_NUMBER() OVER (
           PARTITION BY "installationId", "billingMonth"
           ORDER BY "createdAt" DESC, "id" DESC
         ) AS rn
  FROM "SubscriptionInvoice"
  WHERE "installationId" IS NOT NULL AND "status" <> 'VOID'
)
UPDATE "SubscriptionInvoice"
SET "status" = 'VOID',
    "voidReason" = COALESCE("voidReason", 'Deduplicated during billing migration')
WHERE "id" IN (SELECT "id" FROM ranked WHERE rn > 1);

-- Prevent duplicate active (non-VOID) invoices per installation and billing month
CREATE UNIQUE INDEX "SubscriptionInvoice_active_period_key"
ON "SubscriptionInvoice" ("installationId", "billingMonth")
WHERE "installationId" IS NOT NULL AND "status" <> 'VOID';
