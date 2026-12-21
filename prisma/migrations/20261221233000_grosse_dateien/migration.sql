-- Kundendateien liegen ab jetzt auf der Festplatte (bis 2 GB, in Stücken hochgeladen). Ältere Dateien bleiben in der Datenbank.
ALTER TABLE "CustomerFile" ALTER COLUMN "data" DROP NOT NULL,
ADD COLUMN "path" TEXT,
ADD COLUMN "received" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "complete" BOOLEAN NOT NULL DEFAULT true;
