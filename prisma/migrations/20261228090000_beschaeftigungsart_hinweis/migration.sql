-- Bestätigungen des Hinweises in der Team-App (nur ergänzend). Der bestätigte Wortlaut wird mitgespeichert.
CREATE TABLE "NoticeConfirmation" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "userName" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "confirmedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoticeConfirmation_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "NoticeConfirmation_userId_confirmedAt_idx" ON "NoticeConfirmation"("userId", "confirmedAt");
ALTER TABLE "NoticeConfirmation" ADD CONSTRAINT "NoticeConfirmation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
