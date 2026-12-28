-- CreateTable
CREATE TABLE "RunningCost" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'KOSTEN',
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'WARTUNG',
    "amount" DOUBLE PRECISION NOT NULL,
    "per" TEXT NOT NULL DEFAULT 'JAHR',
    "every" INTEGER NOT NULL DEFAULT 1,
    "perPiece" BOOLEAN NOT NULL DEFAULT true,
    "vendor" TEXT,
    "startDate" DATE,
    "endDate" DATE,
    "cancelBy" DATE,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RunningCost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_ArticleToRunningCost" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_ArticleToRunningCost_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_ArticleToRunningCost_B_index" ON "_ArticleToRunningCost"("B");

-- AddForeignKey
ALTER TABLE "_ArticleToRunningCost" ADD CONSTRAINT "_ArticleToRunningCost_A_fkey" FOREIGN KEY ("A") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ArticleToRunningCost" ADD CONSTRAINT "_ArticleToRunningCost_B_fkey" FOREIGN KEY ("B") REFERENCES "RunningCost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

