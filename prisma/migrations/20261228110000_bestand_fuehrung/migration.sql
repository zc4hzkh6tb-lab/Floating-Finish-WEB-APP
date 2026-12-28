-- Bestand: Einzelgeräte (mit Seriennummer) oder Mengenartikel. Es wird nur ergänzt, nichts gelöscht.
ALTER TABLE "Article" ADD COLUMN "tracking" TEXT NOT NULL DEFAULT 'MENGE';
ALTER TABLE "InventoryUnit" ADD COLUMN "purchasePrice" DOUBLE PRECISION;
-- Die Spalte legt auch der Umbau der Schadensmeldungen an, je nachdem was zuerst kommt
ALTER TABLE "DamageReport" ADD COLUMN IF NOT EXISTS "quantity" INTEGER NOT NULL DEFAULT 1;

CREATE TABLE "StockMovement" (
    "id" TEXT NOT NULL,
    "articleId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DOUBLE PRECISION,
    "date" DATE NOT NULL,
    "note" TEXT,
    "by" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "StockMovement_articleId_idx" ON "StockMovement"("articleId");
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Artikel mit erfassten Geräten werden einzeln geführt, alle anderen bleiben Mengenartikel
UPDATE "Article" a SET "tracking" = 'EINZEL'
WHERE NOT a."placeholder" AND (NOT a."isBundle" OR a."bundleFixed") AND EXISTS (SELECT 1 FROM "InventoryUnit" u WHERE u."articleId" = a."id");

-- Fehlende Geräte ohne Seriennummer anlegen, damit der Bestand gleich bleibt
INSERT INTO "InventoryUnit" ("id", "articleId")
SELECT 'u' || replace(gen_random_uuid()::text, '-', ''), a."id"
FROM "Article" a
CROSS JOIN LATERAL generate_series(1, a."quantity" - (SELECT count(*)::int FROM "InventoryUnit" u WHERE u."articleId" = a."id")) n
WHERE a."tracking" = 'EINZEL';

UPDATE "Article" a SET "quantity" = (SELECT count(*) FROM "InventoryUnit" u WHERE u."articleId" = a."id") WHERE a."tracking" = 'EINZEL';

-- Ausgemusterte Stücke aus alten Schadensmeldungen mindern künftig den Mengenbestand. Vorab ausgleichen, damit sich die Zahl jetzt nicht ändert
UPDATE "Article" a SET "quantity" = a."quantity" + d.n
FROM (SELECT "articleId", sum("quantity")::int AS n FROM "DamageReport" WHERE "unitId" IS NULL AND "status" = 'AUSGEMUSTERT' GROUP BY "articleId") d
WHERE d."articleId" = a."id" AND a."tracking" = 'MENGE' AND NOT a."placeholder" AND (NOT a."isBundle" OR a."bundleFixed");
