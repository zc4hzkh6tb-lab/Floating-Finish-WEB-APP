-- Kundenportal: gesperrte Links bleiben gesperrt, automatisch erzeugte Links sind erkennbar
ALTER TABLE "BookingRequest" ADD COLUMN "portalBlocked" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "BookingRequest" ADD COLUMN "portalAuto" BOOLEAN NOT NULL DEFAULT false;

-- Dateien einzeln für den Kunden freigeben. Vorhandene Dateien waren schon sichtbar und bleiben es.
ALTER TABLE "CustomerFile" ADD COLUMN "visibleToCustomer" BOOLEAN NOT NULL DEFAULT true;
