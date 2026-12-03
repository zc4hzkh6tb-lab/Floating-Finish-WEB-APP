-- AlterTable
ALTER TABLE "PlanSymbol" ADD COLUMN     "prefix" TEXT,
ADD COLUMN     "shape" TEXT NOT NULL DEFAULT 'GENERIC',
ALTER COLUMN "icon" SET DEFAULT '';

-- Bisherige Emoji-Symbole auf gezeichnete Symbole umstellen
UPDATE "PlanSymbol" SET "shape" = 'CAM_MANNED', "prefix" = 'K' WHERE "name" = 'Kamera bemannt';
UPDATE "PlanSymbol" SET "shape" = 'CAM_PTZ', "prefix" = 'K' WHERE "name" = 'PTZ-Kamera';
UPDATE "PlanSymbol" SET "shape" = 'DRONE', "prefix" = 'D' WHERE "name" = 'Drohne';
UPDATE "PlanSymbol" SET "shape" = 'REGIE' WHERE "name" = 'Regie';
UPDATE "PlanSymbol" SET "shape" = 'HEADSET', "prefix" = 'SP', "name" = 'Sprecher / Headset' WHERE "name" = 'Sprecher';
UPDATE "PlanSymbol" SET "shape" = 'LED_WALL' WHERE "name" = 'LED-Wand';
UPDATE "PlanSymbol" SET "shape" = 'POWER' WHERE "name" = 'Strom';
UPDATE "PlanSymbol" SET "shape" = 'ROUTER' WHERE "name" = 'Internet / Router';
UPDATE "PlanSymbol" SET "shape" = 'FLAG', "name" = 'Start / Ziel' WHERE "name" = 'Start';
