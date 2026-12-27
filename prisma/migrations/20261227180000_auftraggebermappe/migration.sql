-- AlterTable
ALTER TABLE "Offer" ADD COLUMN     "accepted" JSONB,
ADD COLUMN     "acceptedHash" TEXT,
ADD COLUMN     "folderHidden" TEXT[],
ADD COLUMN     "summary" TEXT;

-- AlterTable
ALTER TABLE "Plan" ADD COLUMN     "visibleToCustomer" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "NeedTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "area" TEXT NOT NULL DEFAULT 'STROM',
    "amount" TEXT,
    "place" TEXT,
    "ledOnly" BOOLEAN NOT NULL DEFAULT false,
    "packageId" TEXT,
    "addonId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "NeedTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobNeed" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "amount" TEXT,
    "place" TEXT,
    "source" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "JobNeed_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "JobNeed_bookingId_idx" ON "JobNeed"("bookingId");

-- AddForeignKey
ALTER TABLE "NeedTemplate" ADD CONSTRAINT "NeedTemplate_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NeedTemplate" ADD CONSTRAINT "NeedTemplate_addonId_fkey" FOREIGN KEY ("addonId") REFERENCES "Addon"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobNeed" ADD CONSTRAINT "JobNeed_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "BookingRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

