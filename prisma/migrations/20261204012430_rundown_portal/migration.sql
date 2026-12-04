-- AlterTable
ALTER TABLE "BookingRequest" ADD COLUMN     "copiedFromId" TEXT,
ADD COLUMN     "portalToken" TEXT,
ADD COLUMN     "reportLinks" TEXT,
ADD COLUMN     "reportPeak" INTEGER,
ADD COLUMN     "reportText" TEXT,
ADD COLUMN     "reportViews" INTEGER;

-- CreateTable
CREATE TABLE "RundownItem" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "date" DATE,
    "sortOrder" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "time" TEXT,
    "durationMin" INTEGER,
    "kind" TEXT NOT NULL DEFAULT 'KLASSE',
    "title" TEXT NOT NULL,
    "note" TEXT,
    "done" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "RundownItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TechCheck" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "by" TEXT NOT NULL,
    "uploadMbps" DOUBLE PRECISION,
    "downloadMbps" DOUBLE PRECISION,
    "pingMs" DOUBLE PRECISION,
    "connection" TEXT,
    "items" JSONB,
    "notes" TEXT,

    CONSTRAINT "TechCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerFile" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "uploadedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerFile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BookingRequest_portalToken_key" ON "BookingRequest"("portalToken");

-- AddForeignKey
ALTER TABLE "RundownItem" ADD CONSTRAINT "RundownItem_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "BookingRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TechCheck" ADD CONSTRAINT "TechCheck_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "BookingRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerFile" ADD CONSTRAINT "CustomerFile_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "BookingRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

