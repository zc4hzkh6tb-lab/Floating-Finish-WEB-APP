-- Kameras, die fest im Paket stecken (für den Kamera-Zähler der Buchung)
ALTER TABLE "Package" ADD COLUMN "includedCameras" INTEGER;
-- Beispielwerte für die Startpakete, im Backoffice unter Pakete änderbar
UPDATE "Package" SET "includedCameras" = 2 WHERE "code" = 'BASIS';
UPDATE "Package" SET "includedCameras" = 3 WHERE "code" = 'STANDARD';
UPDATE "Package" SET "includedCameras" = 4 WHERE "code" = 'PREMIUM';

-- Strom und Ballast je LED-Wand-Größe
ALTER TABLE "LedSize" ADD COLUMN "power" TEXT, ADD COLUMN "ballast" TEXT;

-- Wer die LED-Wand stellt: VON_UNS | KUNDE | KEINE (leer bei älteren Anfragen)
ALTER TABLE "BookingRequest" ADD COLUMN "ledWallSource" TEXT;

-- Bestätigter Hinweistext bei eigenem Ständerwerk
ALTER TABLE "LedWallRequest" ADD COLUMN "mountTerms" TEXT;
