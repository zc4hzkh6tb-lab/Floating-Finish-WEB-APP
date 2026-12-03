-- CreateTable
CREATE TABLE "DispoBoard" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ownerId" TEXT,
    "articleIds" TEXT[],
    "categoryIds" TEXT[],
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DispoBoard_pkey" PRIMARY KEY ("id")
);
