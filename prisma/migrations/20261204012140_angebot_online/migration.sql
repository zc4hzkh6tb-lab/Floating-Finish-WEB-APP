-- AlterTable
ALTER TABLE "Offer" ADD COLUMN     "acceptedAt" TIMESTAMP(3),
ADD COLUMN     "acceptedBy" TEXT,
ADD COLUMN     "customerNote" TEXT,
ADD COLUMN     "publicToken" TEXT,
ADD COLUMN     "signature" TEXT,
ADD COLUMN     "variant" TEXT,
ADD COLUMN     "viewedAt" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "Offer_publicToken_key" ON "Offer"("publicToken");

