-- AlterTable
ALTER TABLE "PlanSymbol" ADD COLUMN     "lineStyle" TEXT NOT NULL DEFAULT 'solid';

-- CreateTable
CREATE TABLE "PlanSymbolSet" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "teamId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PlanSymbolSet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_PlanSymbolToPlanSymbolSet" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_PlanSymbolToPlanSymbolSet_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "PlanSymbolSet_name_key" ON "PlanSymbolSet"("name");

-- CreateIndex
CREATE INDEX "_PlanSymbolToPlanSymbolSet_B_index" ON "_PlanSymbolToPlanSymbolSet"("B");

-- AddForeignKey
ALTER TABLE "PlanSymbolSet" ADD CONSTRAINT "PlanSymbolSet_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "CrewTeam"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_PlanSymbolToPlanSymbolSet" ADD CONSTRAINT "_PlanSymbolToPlanSymbolSet_A_fkey" FOREIGN KEY ("A") REFERENCES "PlanSymbol"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_PlanSymbolToPlanSymbolSet" ADD CONSTRAINT "_PlanSymbolToPlanSymbolSet_B_fkey" FOREIGN KEY ("B") REFERENCES "PlanSymbolSet"("id") ON DELETE CASCADE ON UPDATE CASCADE;
