-- AlterTable
ALTER TABLE "SeriesEvent" ADD COLUMN     "adOffer" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "AdSlot" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "text" TEXT NOT NULL DEFAULT '',
    "place" TEXT NOT NULL DEFAULT 'LIVESTREAM',
    "scene" TEXT NOT NULL DEFAULT 'logo',
    "image" TEXT,
    "unit" TEXT NOT NULL DEFAULT '',
    "priceFrom" DOUBLE PRECISION,
    "media" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "maxSeconds" INTEGER,
    "askOften" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdInquiry" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'NEU',
    "company" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "website" TEXT,
    "slots" JSONB NOT NULL,
    "whenMode" TEXT NOT NULL,
    "events" JSONB NOT NULL DEFAULT '[]',
    "dateFrom" DATE,
    "dateTo" DATE,
    "content" TEXT NOT NULL,
    "material" TEXT NOT NULL,
    "materialUrl" TEXT,
    "budget" TEXT,
    "message" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdInquiry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AdInquiry_number_key" ON "AdInquiry"("number");

-- CreateIndex
CREATE INDEX "AdInquiry_status_idx" ON "AdInquiry"("status");

-- Werbeflächen aus dem Vorschlag als Grundlage, ohne Preise. Einmalig: gelöschte Flächen kommen nicht wieder.
INSERT INTO "AdSlot" ("id", "name", "text", "place", "scene", "unit", "media", "maxSeconds", "askOften", "sortOrder") VALUES
('werbung-logo', 'Logo im Livestream', 'Dein Logo steht in den Laufpausen oben rechts im Bild.', 'LIVESTREAM', 'logo', 'je Veranstaltungstag', ARRAY['BILD'], NULL, false, 10),
('werbung-klasse', 'Klasse präsentieren', 'Bauchbinde „Präsentiert von“ zu jedem Start in einer Klasse. Nur ein Partner je Klasse.', 'LIVESTREAM', 'klasse', 'je Klasse und Tag', ARRAY['BILD'], NULL, false, 20),
('werbung-tafel', 'Sponsorentafel', 'Dein Logo als stehendes Bild, bis zu 5 Sekunden, zu Beginn und in den Pausen.', 'LIVESTREAM', 'karte', 'je Veranstaltungstag', ARRAY['BILD'], 5, true, 30),
('werbung-sprecher', 'Nennung durch den Sprecher', 'Unser Sprecher erwähnt dich live. Den Text stimmen wir mit dir ab.', 'LIVESTREAM', 'sprecher', 'je Nennung', ARRAY['TEXT'], NULL, true, 40),
('werbung-led', 'Werbung auf der LED-Wand', 'Dein Spot oder dein Bild läuft vor Ort in den Pausen.', 'VORORT', 'led', 'je Veranstaltungstag', ARRAY['VIDEO', 'BILD'], NULL, true, 50),
('werbung-homepage', 'Logo auf unserer Homepage', 'Dein Logo mit Link im Bereich „Unsere Partner“.', 'ONLINE', 'web', 'je Saison', ARRAY['BILD'], NULL, false, 60);
