-- CreateEnum
CREATE TYPE "RestoreTestStatus" AS ENUM ('UNTESTED', 'PASSED', 'FAILED');

-- AlterTable
ALTER TABLE "BackupRecord" ADD COLUMN     "isEncrypted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "offsiteKey" TEXT,
ADD COLUMN     "restoreTestNotes" TEXT,
ADD COLUMN     "restoreTestStatus" "RestoreTestStatus" NOT NULL DEFAULT 'UNTESTED',
ADD COLUMN     "restoreTestedAt" TIMESTAMP(3),
ADD COLUMN     "storageProvider" TEXT NOT NULL DEFAULT 'LOCAL',
ADD COLUMN     "uploadsFileName" TEXT;
