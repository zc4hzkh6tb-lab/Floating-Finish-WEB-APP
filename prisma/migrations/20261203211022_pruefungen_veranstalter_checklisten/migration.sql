-- AlterTable
ALTER TABLE "ChecklistTemplate" ADD COLUMN     "favorite" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Organizer" ADD COLUMN     "billingEmail" TEXT,
ADD COLUMN     "billingName" TEXT,
ADD COLUMN     "customerNo" TEXT,
ADD COLUMN     "eventAccess" TEXT,
ADD COLUMN     "eventContactName" TEXT,
ADD COLUMN     "eventContactPhone" TEXT,
ADD COLUMN     "eventLocationId" TEXT,
ADD COLUMN     "eventMonth" TEXT,
ADD COLUMN     "eventName" TEXT,
ADD COLUMN     "eventNotes" TEXT,
ADD COLUMN     "paymentTerms" TEXT,
ADD COLUMN     "website" TEXT;

-- CreateTable
CREATE TABLE "MaintenanceTask" (
    "id" TEXT NOT NULL,
    "articleId" TEXT NOT NULL,
    "unitId" TEXT,
    "name" TEXT NOT NULL,
    "intervalDays" INTEGER NOT NULL,
    "lastDone" TIMESTAMP(3),
    "lastBy" TEXT,
    "nextDue" DATE NOT NULL,
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MaintenanceTask_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "Organizer" ADD CONSTRAINT "Organizer_eventLocationId_fkey" FOREIGN KEY ("eventLocationId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceTask" ADD CONSTRAINT "MaintenanceTask_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceTask" ADD CONSTRAINT "MaintenanceTask_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "InventoryUnit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
