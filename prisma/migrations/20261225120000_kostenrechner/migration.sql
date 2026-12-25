-- CreateTable
CREATE TABLE "Costing" (
    "id" TEXT NOT NULL,
    "articleId" TEXT,
    "rigId" TEXT,
    "newPrice" DOUBLE PRECISION,
    "residualPct" DOUBLE PRECISION,
    "lifeYears" DOUBLE PRECISION,
    "daysPerYear" DOUBLE PRECISION,
    "care" DOUBLE PRECISION,
    "maintenance" DOUBLE PRECISION,
    "repair" DOUBLE PRECISION,
    "other" DOUBLE PRECISION,
    "profitPct" DOUBLE PRECISION,
    "discountPct" DOUBLE PRECISION,
    "extraPurchase" DOUBLE PRECISION,
    "price" DOUBLE PRECISION,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Costing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CrewRate" (
    "id" TEXT NOT NULL,
    "positionId" TEXT NOT NULL,
    "dayCost" DOUBLE PRECISION,
    "dayPrice" DOUBLE PRECISION,

    CONSTRAINT "CrewRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Calculation" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "packageId" TEXT,
    "bookingId" TEXT,
    "data" JSONB NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Calculation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Costing_articleId_key" ON "Costing"("articleId");

-- CreateIndex
CREATE UNIQUE INDEX "Costing_rigId_key" ON "Costing"("rigId");

-- CreateIndex
CREATE UNIQUE INDEX "CrewRate_positionId_key" ON "CrewRate"("positionId");

-- AddForeignKey
ALTER TABLE "Costing" ADD CONSTRAINT "Costing_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Costing" ADD CONSTRAINT "Costing_rigId_fkey" FOREIGN KEY ("rigId") REFERENCES "Rig"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrewRate" ADD CONSTRAINT "CrewRate_positionId_fkey" FOREIGN KEY ("positionId") REFERENCES "Position"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Calculation" ADD CONSTRAINT "Calculation_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Calculation" ADD CONSTRAINT "Calculation_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "BookingRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

