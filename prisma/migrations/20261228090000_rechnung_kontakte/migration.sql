-- Rechnungsanschrift, Ansprechpartner Finanzen und weitere Kontakte je Anfrage (contact* = Ansprechpartner vor Ort)
ALTER TABLE "BookingRequest" ADD COLUMN "billingName" TEXT,
ADD COLUMN "billingStreet" TEXT,
ADD COLUMN "billingZip" TEXT,
ADD COLUMN "billingCity" TEXT,
ADD COLUMN "billingCountry" TEXT,
ADD COLUMN "vatId" TEXT,
ADD COLUMN "billingContactName" TEXT,
ADD COLUMN "billingContactEmail" TEXT,
ADD COLUMN "billingContactPhone" TEXT,
ADD COLUMN "extraContacts" JSONB;
