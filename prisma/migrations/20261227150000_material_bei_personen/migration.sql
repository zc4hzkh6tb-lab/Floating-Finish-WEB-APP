-- AlterTable
ALTER TABLE "Article" ADD COLUMN     "crewPositionId" TEXT;

-- AlterTable
ALTER TABLE "InventoryUnit" ADD COLUMN     "holderId" TEXT;

-- AlterTable
ALTER TABLE "JobPosition" ADD COLUMN     "staffRequestId" TEXT;

-- AlterTable
ALTER TABLE "Position" ADD COLUMN     "bringsGear" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "StaffRequest" ADD COLUMN     "positionId" TEXT;

-- CreateTable
CREATE TABLE "PersonStock" (
    "id" TEXT NOT NULL,
    "articleId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "PersonStock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_PersonStockToPosition" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_PersonStockToPosition_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "PersonStock_userId_idx" ON "PersonStock"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "PersonStock_articleId_userId_key" ON "PersonStock"("articleId", "userId");

-- CreateIndex
CREATE INDEX "_PersonStockToPosition_B_index" ON "_PersonStockToPosition"("B");

-- CreateIndex
CREATE UNIQUE INDEX "Article_crewPositionId_key" ON "Article"("crewPositionId");

-- AddForeignKey
ALTER TABLE "StaffRequest" ADD CONSTRAINT "StaffRequest_positionId_fkey" FOREIGN KEY ("positionId") REFERENCES "Position"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonStock" ADD CONSTRAINT "PersonStock_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonStock" ADD CONSTRAINT "PersonStock_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Article" ADD CONSTRAINT "Article_crewPositionId_fkey" FOREIGN KEY ("crewPositionId") REFERENCES "Position"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobPosition" ADD CONSTRAINT "JobPosition_staffRequestId_fkey" FOREIGN KEY ("staffRequestId") REFERENCES "StaffRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryUnit" ADD CONSTRAINT "InventoryUnit_holderId_fkey" FOREIGN KEY ("holderId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_PersonStockToPosition" ADD CONSTRAINT "_PersonStockToPosition_A_fkey" FOREIGN KEY ("A") REFERENCES "PersonStock"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_PersonStockToPosition" ADD CONSTRAINT "_PersonStockToPosition_B_fkey" FOREIGN KEY ("B") REFERENCES "Position"("id") ON DELETE CASCADE ON UPDATE CASCADE;

