-- Vermerk an der Rechnungszeile, dass die Ware in den Bestand gebucht ist
ALTER TABLE "PurchaseLine" ADD COLUMN "stockedAt" TIMESTAMP(3),
ADD COLUMN "stockedQty" INTEGER;
