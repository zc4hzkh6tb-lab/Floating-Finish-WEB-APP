-- CreateTable
CREATE TABLE "RigExcludedAddon" (
    "rigId" TEXT NOT NULL,
    "addonId" TEXT NOT NULL,

    CONSTRAINT "RigExcludedAddon_pkey" PRIMARY KEY ("rigId","addonId")
);

-- AddForeignKey
ALTER TABLE "RigExcludedAddon" ADD CONSTRAINT "RigExcludedAddon_rigId_fkey" FOREIGN KEY ("rigId") REFERENCES "Rig"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RigExcludedAddon" ADD CONSTRAINT "RigExcludedAddon_addonId_fkey" FOREIGN KEY ("addonId") REFERENCES "Addon"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- PTZ-Kameras gehen nicht mit der mittleren Anlage
INSERT INTO "RigExcludedAddon" ("rigId", "addonId")
SELECT r."id", a."id" FROM "Rig" r CROSS JOIN "Addon" a
WHERE r."name" ILIKE '%mittel%' AND (a."code" LIKE 'PTZ%' OR a."name" ILIKE '%PTZ%');
