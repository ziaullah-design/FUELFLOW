-- AlterTable
ALTER TABLE "CreditTransaction" ADD COLUMN     "editReason" TEXT,
ADD COLUMN     "editedAt" TIMESTAMP(3),
ADD COLUMN     "editedByName" TEXT,
ADD COLUMN     "editedByUsername" TEXT;

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "editReason" TEXT,
ADD COLUMN     "editedAt" TIMESTAMP(3),
ADD COLUMN     "editedByName" TEXT,
ADD COLUMN     "editedByUsername" TEXT;

-- AlterTable
ALTER TABLE "Sale" ADD COLUMN     "editReason" TEXT,
ADD COLUMN     "editedAt" TIMESTAMP(3),
ADD COLUMN     "editedByName" TEXT,
ADD COLUMN     "editedByUsername" TEXT;

-- AlterTable
ALTER TABLE "ShopSale" ADD COLUMN     "editReason" TEXT,
ADD COLUMN     "editedAt" TIMESTAMP(3),
ADD COLUMN     "editedByName" TEXT,
ADD COLUMN     "editedByUsername" TEXT;
