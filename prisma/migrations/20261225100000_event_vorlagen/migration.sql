-- AlterTable
ALTER TABLE "BookingRequest" ADD COLUMN     "eventTemplateId" TEXT;

-- CreateTable
CREATE TABLE "EventTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "rigId" TEXT,
    "packageId" TEXT,
    "perspectives" INTEGER,
    "speakers" INTEGER,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventTemplateTime" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "anchor" TEXT NOT NULL DEFAULT 'START',
    "dayOffset" INTEGER NOT NULL DEFAULT 0,
    "time" TEXT NOT NULL,
    "endTime" TEXT,
    "note" TEXT,

    CONSTRAINT "EventTemplateTime_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventTemplateItem" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "articleId" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL DEFAULT 1,

    CONSTRAINT "EventTemplateItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_AddonToEventTemplate" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_AddonToEventTemplate_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_ChecklistTemplateToEventTemplate" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_ChecklistTemplateToEventTemplate_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_EventTemplateToPlan" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_EventTemplateToPlan_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "EventTemplateItem_templateId_articleId_key" ON "EventTemplateItem"("templateId", "articleId");

-- CreateIndex
CREATE INDEX "_AddonToEventTemplate_B_index" ON "_AddonToEventTemplate"("B");

-- CreateIndex
CREATE INDEX "_ChecklistTemplateToEventTemplate_B_index" ON "_ChecklistTemplateToEventTemplate"("B");

-- CreateIndex
CREATE INDEX "_EventTemplateToPlan_B_index" ON "_EventTemplateToPlan"("B");

-- AddForeignKey
ALTER TABLE "BookingRequest" ADD CONSTRAINT "BookingRequest_eventTemplateId_fkey" FOREIGN KEY ("eventTemplateId") REFERENCES "EventTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventTemplate" ADD CONSTRAINT "EventTemplate_rigId_fkey" FOREIGN KEY ("rigId") REFERENCES "Rig"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventTemplate" ADD CONSTRAINT "EventTemplate_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventTemplateTime" ADD CONSTRAINT "EventTemplateTime_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "EventTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventTemplateItem" ADD CONSTRAINT "EventTemplateItem_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "EventTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventTemplateItem" ADD CONSTRAINT "EventTemplateItem_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AddonToEventTemplate" ADD CONSTRAINT "_AddonToEventTemplate_A_fkey" FOREIGN KEY ("A") REFERENCES "Addon"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AddonToEventTemplate" ADD CONSTRAINT "_AddonToEventTemplate_B_fkey" FOREIGN KEY ("B") REFERENCES "EventTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ChecklistTemplateToEventTemplate" ADD CONSTRAINT "_ChecklistTemplateToEventTemplate_A_fkey" FOREIGN KEY ("A") REFERENCES "ChecklistTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ChecklistTemplateToEventTemplate" ADD CONSTRAINT "_ChecklistTemplateToEventTemplate_B_fkey" FOREIGN KEY ("B") REFERENCES "EventTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_EventTemplateToPlan" ADD CONSTRAINT "_EventTemplateToPlan_A_fkey" FOREIGN KEY ("A") REFERENCES "EventTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_EventTemplateToPlan" ADD CONSTRAINT "_EventTemplateToPlan_B_fkey" FOREIGN KEY ("B") REFERENCES "Plan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

