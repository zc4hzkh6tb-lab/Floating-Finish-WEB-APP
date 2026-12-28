-- Checklisten, die von selbst in jeden Auftrag kommen
ALTER TABLE "ChecklistTemplate" ADD COLUMN "auto" BOOLEAN NOT NULL DEFAULT false;
-- Im Job entfernte Listen bleiben gemerkt, damit sie nicht von selbst wiederkommen
ALTER TABLE "Checklist" ADD COLUMN "removed" BOOLEAN NOT NULL DEFAULT false;
-- Die drei allgemeinen Startvorlagen gelten ab jetzt für jeden Auftrag
UPDATE "ChecklistTemplate" SET "auto" = true WHERE "positionId" IS NULL AND "name" IN ('Vor der Abfahrt', 'Aufbau vor Ort', 'Abbau');
CREATE INDEX "Checklist_bookingId_idx" ON "Checklist"("bookingId");
-- Beispielvorlage Kamera: Übergabe und Sicherheit statt Arbeitsanweisung, nur wenn sie noch unverändert ist
UPDATE "ChecklistTemplate" SET "name" = 'Kamera: Material & Übergabe (Beispiel)', "items" = ARRAY['Kamera, Objektiv und Regenschutz übernommen', 'Stativ mit Platte übernommen', 'Akkus und Speicherkarten übernommen', 'SDI-Kabel und Ersatzkabel übernommen', 'Bildsignal, Tally und Intercom mit der Regie abgestimmt', 'Standplatz und Kabelweg gesichert', 'Material vollständig zurückgegeben, Schäden gemeldet'] WHERE "name" = 'Kamera: Einpacken & Aufbau (Beispiel)' AND "items" = ARRAY['Akkus geladen (mind. 3)', 'Speicherkarten formatiert', 'Objektivdeckel und Regenschutz eingepackt', 'Stativ mit Platte', 'SDI-Kabel und Ersatzkabel', 'Vor Ort: Weißabgleich und Fokus prüfen', 'Tally und Intercom testen'];
