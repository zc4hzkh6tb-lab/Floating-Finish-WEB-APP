-- Gefahrene Serien je Veranstaltungstag (Codes aus "Series"). Leer an allen Tagen = Serien der Anfrage gelten für jeden Tag.
ALTER TABLE "BookingDay" ADD COLUMN "seriesCodes" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Vorgaben und Zuschuss des Verbands je Serie
ALTER TABLE "Series" ADD COLUMN "funder" TEXT,
ADD COLUMN "rules" TEXT,
ADD COLUMN "funds" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "fundingAmounts" JSONB;

-- Ansprechpartner je Serie (nur intern)
CREATE TABLE "SeriesContact" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "area" TEXT NOT NULL DEFAULT 'SONSTIGES',
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeriesContact_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SeriesContact_seriesId_idx" ON "SeriesContact"("seriesId");
ALTER TABLE "SeriesContact" ADD CONSTRAINT "SeriesContact_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "Series"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Kontrolle im Job: Mindestwerte und Punkte zum Abhaken je Serie, Erledigtes je Job
ALTER TABLE "Series" ADD COLUMN "minCameras" INTEGER,
ADD COLUMN "minSpeakers" INTEGER,
ADD COLUMN "checkItems" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "BookingRequest" ADD COLUMN "seriesDone" TEXT[] DEFAULT ARRAY[]::TEXT[];
