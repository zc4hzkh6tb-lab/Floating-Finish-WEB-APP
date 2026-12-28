-- Schadensmeldung: Wann, Wo, Wie, Stückzahl und wer gemeldet hat; Regeln, wer Meldungen bekommt. Nur Ergänzungen.
-- AlterTable
ALTER TABLE "DamageReport" ADD COLUMN "cause" TEXT,
ADD COLUMN "happenedAt" TIMESTAMP(3),
ADD COLUMN "place" TEXT,
ADD COLUMN IF NOT EXISTS "quantity" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "reporterId" TEXT;

-- CreateTable
CREATE TABLE "DamageRule" (
    "id" TEXT NOT NULL,
    "teamId" TEXT,
    "minPrice" DOUBLE PRECISION,
    "teamMembers" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DamageRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DamageNotice" (
    "reportId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "seenAt" TIMESTAMP(3),
    "cc" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "DamageNotice_pkey" PRIMARY KEY ("reportId","userId")
);

-- CreateTable
CREATE TABLE "_DamageRuleToUser" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_DamageRuleToUser_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_CrewTeamToDamageReport" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_CrewTeamToDamageReport_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "DamageNotice_userId_seenAt_idx" ON "DamageNotice"("userId", "seenAt");

-- CreateIndex
CREATE INDEX "_DamageRuleToUser_B_index" ON "_DamageRuleToUser"("B");

-- CreateIndex
CREATE INDEX "_CrewTeamToDamageReport_B_index" ON "_CrewTeamToDamageReport"("B");

-- AddForeignKey
ALTER TABLE "DamageReport" ADD CONSTRAINT "DamageReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DamageRule" ADD CONSTRAINT "DamageRule_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "CrewTeam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DamageNotice" ADD CONSTRAINT "DamageNotice_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "DamageReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DamageNotice" ADD CONSTRAINT "DamageNotice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_DamageRuleToUser" ADD CONSTRAINT "_DamageRuleToUser_A_fkey" FOREIGN KEY ("A") REFERENCES "DamageRule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_DamageRuleToUser" ADD CONSTRAINT "_DamageRuleToUser_B_fkey" FOREIGN KEY ("B") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_CrewTeamToDamageReport" ADD CONSTRAINT "_CrewTeamToDamageReport_A_fkey" FOREIGN KEY ("A") REFERENCES "CrewTeam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_CrewTeamToDamageReport" ADD CONSTRAINT "_CrewTeamToDamageReport_B_fkey" FOREIGN KEY ("B") REFERENCES "DamageReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

