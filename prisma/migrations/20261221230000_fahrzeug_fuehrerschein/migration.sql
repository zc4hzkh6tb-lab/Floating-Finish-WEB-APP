-- Benötigter Führerschein je Fahrzeug (leer = keine Vorgabe)
ALTER TABLE "Vehicle" ADD COLUMN "licenseId" TEXT;
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_licenseId_fkey" FOREIGN KEY ("licenseId") REFERENCES "LicenseClass"("id") ON DELETE SET NULL ON UPDATE CASCADE;
