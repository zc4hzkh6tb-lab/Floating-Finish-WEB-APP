# Floating Finish

Buchungstool, Backoffice und (später) Team-App für Livestreams von Tractor-Pulling-Veranstaltungen.

## Stand: Stufe 1

- `/buchen` – Buchungsstrecke für Kunden: Veranstaltung → Grundsetup → Add-ons (je Tag buchbar) → LED-Wand (nur bei Buchung der Wand) → Zusammenfassung → Anfrage
- `/backoffice` – Liste und Detailansicht der Anfragen (vorläufig per Benutzer/Passwort geschützt)
- Stammdaten (Serien, Pakete, Add-ons) in der Datenbank, Startwerte in `prisma/seed.ts`

**Platzhalter:** Pakete (Basis/Standard/Premium), LED-Wand-Größen, Richtpreise und die „vor Ort benötigt“-Hinweise sind vorläufig.

## Login und Rollen

- `/login` für Backoffice und Team-App. Beim allerersten Login (noch keine Nutzer) wird mit `BACKOFFICE_USER` / `BACKOFFICE_PASSWORD` automatisch ein Admin angelegt.
- Rollen: **Admin** (alles inkl. Nutzerverwaltung), **Planung** (Backoffice), **Team** (nur Team-App unter `/app`).
- Empfohlen: `AUTH_SECRET` (lange Zufallszeichenkette) als Umgebungsvariable setzen.

## Lokal starten

Voraussetzung: Node.js 20+ und eine PostgreSQL-Datenbank.

```bash
cp .env.example .env        # DATABASE_URL und Backoffice-Zugang eintragen
npm install
npx prisma migrate deploy
npm run db:seed
npm run dev
```

Dann http://localhost:3000 öffnen.

## Tech

Next.js 15 (App Router, TypeScript), Tailwind CSS 4, Prisma 6 mit PostgreSQL (später Supabase), Zod.

## Test-Deployment (Vercel + Supabase, kostenlos)

**Einfachster Weg:** Im Vercel-Projekt unter **Storage → Create Database → Supabase** eine Datenbank verbinden. Vercel setzt die Zugangsdaten dann selbst, `DATABASE_URL` wird nicht gebraucht. Danach Backoffice-Variablen setzen und neu deployen.

Alternativ manuell:

1. Auf supabase.com ein Projekt anlegen (Region Frankfurt). Unter **Connect** den Connection String „Session pooler“ kopieren und das Datenbank-Passwort einsetzen.
2. Auf vercel.com mit GitHub anmelden, dieses Repository importieren und unter **Environment Variables** eintragen:
   - `DATABASE_URL` – der Connection String aus Schritt 1
   - `BACKOFFICE_USER` und `BACKOFFICE_PASSWORD` – Zugang fürs Backoffice
3. **Deploy** klicken. Beim Build laufen automatisch die Datenbank-Migrationen und die Startdaten (`vercel-build`).

## Gestaltung der Kundenseiten

Backoffice → Einstellungen → Allgemein → **Gestaltung** (`/backoffice/gestaltung`): Bausteine je Seite, Farben, Schrift, Logo, Social Media, Paketbilder, mit Live-Vorschau.

- Regeln, Felder je Baustein und Farbberechnung: `src/lib/design.ts`. Neuer Baustein: Eintrag in `BLOCKS` plus Darstellung in `src/components/site/Blocks.tsx`, der Editor baut die Felder selbst.
- Startseite: Solange nichts veröffentlicht ist, sehen Besucher die Homepage-Vorlage aus `src/lib/homepageTemplate.ts` mit gezeichneten Motiven (`src/components/site/Scene.tsx`). Abschnitte ohne Inhalt fehlen dort und stehen in der Vorschau als gestrichelter Platzhalter.
- Homepage-Vorlage: im Editor unter Startseite → „Homepage-Vorlage laden“. Sie ändert nur den Entwurf.
- Baustein „Livestream“: Umschalten nach den eingetragenen Terminen (deutsche Zeit), ohne Abfrage bei YouTube. Vor dem Klick wird nichts von YouTube geladen. Baustein „Team“: Personen erscheinen nur mit bestätigter Einwilligung.
- Lesen: `loadDesign()` aus `src/lib/designDb.ts`. Gespeichert in `Setting` (`gestaltung.entwurf`, `gestaltung.live`, `gestaltung.vorher`).
- Bilder liegen in der Tabelle `SiteImage` (im Datenbank-Backup enthalten) und sind öffentlich unter `/bilder/[id]`.

## Gestaltung der Dokumente und PDFs

Backoffice → Einstellungen → Gestaltung → **Dokumente & PDFs** (`/backoffice/einstellungen/dokumente`, Recht „Einstellungen“): Bausteine je Dokument, Titelseiten, Briefpapiere, Logo, Farben, Tabellen, Fußzeile, mit Live-Vorschau. Nicht enthalten: QR-Etiketten und der Druck aus dem Plan-Editor.

- Dokumente, Bausteine und Felder: `src/lib/docDesign.ts`. Darstellung: `src/components/docs/DocSheet.tsx` (Rahmen, freie Bausteine) und `content.tsx` (Tabellen). Ein neues Dokument braucht einen Eintrag in `DOCS`, Beispieldaten in `src/app/vorschau/dokument/samples.ts` und eine Seite mit `<DocSheet doc="…">`.
- Lesen: `loadDocLook()` aus `src/lib/docDesignDb.ts`. Gespeichert in `Setting` (`dokumente.entwurf`, `dokumente.live`, `dokumente.vorher`). Solange nichts veröffentlicht ist, gelten die früheren Einstellungen (`mappe`, `briefpapier_url`, `rechnung_text`).
- PDF und Drucken laufen beide über `src/lib/pdf.ts`: Briefpapier, Ränder, Fußzeile und Seitenzahl kommen dort auf jede A4-Seite. Beim Drucken fehlt vorgedrucktes Briefpapier absichtlich.
- Auf Rechnungen lassen sich Briefkopf, Titelzeile und Inhalt nicht ausblenden.

## Backoffice-Module (Stand 27.11.2026)

- **Aufträge:** Anfragen mit Angeboten (Druckansicht/PDF), Materialliste aus Paket-Anlage und Add-on-Material, Aufbauplänen und Projekt-Chat. Schnellanfrage intern (`/backoffice/schnellanfrage`) und öffentlich (`/buchen/schnell`).
- **Lager & Technik:** Inventar mit Einzelgeräten (Serien-/Inventarnummer, Status), Anlagen aus Inventar mit „Kunde sieht“ je Position, Material je Add-on.
- **Personal:** Personalakte mit Adresse, Geburtsdatum, Positionen, Qualifikationen, Führerscheinen.
- **Buchungstool:** Pakete (Anlage, interner Preis), Add-ons in Bereichen (Kameras / Add-ons / Sonstiges / LED), Regeln (Mindestpaket je Serie, Kombination → eigenes Angebot), LED-Bespielung.
- **Auswertungen** nach Jahr und Serie; **Einstellungen** für Firmendaten und Buchungstexte.

### Rechnungsanschrift und Kontakte (Stand 28.12.2026)

- `BookingRequest.contact*` ist der Ansprechpartner vor Ort (bekommt Bestätigung und Angebot), `billing*` die Rechnungsanschrift samt Ansprechpartner für Finanzen (bekommt Rechnungen), `extraContacts` weitere Kontakte mit Aufgabe.
- Prüfregeln und `recipientOf()` (Anschrift auf Dokumenten: Job vor Stammdaten) in `src/lib/contacts.ts`. Die Aufgaben zur Auswahl stehen in den Buchungstexten.

### Serien: Zuschuss, Vorgaben, Kontrolle (Stand 27.12.2026)

Alles zu einer Rennserie steht unter Einstellungen → Buchungsseite → **Serien** (`/backoffice/stammdaten/serien/[id]`).

- **Meisterschaft je Tag:** `BookingDay.seriesCodes`, lesen über `seriesPerDay()` (`src/lib/funding.ts`). Buchungsregeln werden je Tag geprüft, der aufwendigste Tag bestimmt das Mindestpaket für die ganze Veranstaltung.
- **Zuschuss:** je Serie und Paketgröße ein Betrag für den ersten und für jeden weiteren Tag. Rechnung in `src/lib/funding.ts`, Laden in `src/lib/fundingDb.ts`. Im Job eine Position der Art `FUNDING` mit negativem Preis; für die Kalkulation zählt sie als Einnahme vom Verband (`src/lib/calc.ts`).
- **Kontrolle im Job:** Mindestzahl Kameras und Sprecher sowie Punkte zum Abhaken. Feste Regeln in `src/lib/seriesCheck.ts`, keine KI. Eine weitere zählbare Vorgabe braucht ein Feld an `Series` und einen `add("ZAHL", …)` in `checkSeries()`.

### Menü und Event-Vorlagen (Stand 25.12.2026)

- Der Menüaufbau steht in `src/lib/nav.ts`: Hauptmenü mit aufklappbaren Gruppen; verwandte Seiten teilen sich einen Menüpunkt und erscheinen auf der Seite als Reiter (`SectionTabs`). Eine neue Seite möglichst als Reiter eines vorhandenen Punkts eintragen, dazu die Einstellungen als eigener Bereich (öffnet am Desktop ein eigenes Fenster).
- **Event-Vorlagen** (`/backoffice/vorlagen`) bündeln je Anlage Paket, Add-ons, Zeiten, Zusatzmaterial, Checklisten und Pläne. Übernahme im Job oder bei einer neuen Anfrage (`src/lib/eventTemplates.ts`); Vorhandenes wird dabei nicht überschrieben.

### Schnellzugriff und Bedienung am Handy (Stand 27.12.2026)

- **Schnellzugriff:** Stern neben dem Seitentitel (`PinButton`), gespeichert je Nutzer in `User.favorites`. Unter 1024 px zeigt eine Leiste am unteren Rand die ersten drei Favoriten (sonst Jobs, Kalender, Inventar) und das Menü (`MobileBar`).
- **Listen:** Klasse `ff-cards` an der Tabelle macht am Handy aus jeder Zeile eine Karte. `ff-main` = Titelzelle, `ff-first` = steht darüber, `ff-bare` = ohne Beschriftung. Die Beschriftung kommt aus der Titelzeile (`TableTools`).
- **Bausteine:** `Fold` für aufklappbare Stammdaten, `Filters` für Filterleisten (am Handy eingeklappt), `TabBar` für Reiter, `Page` mit `back` für den Rücksprung; lange Erklärungen klappt `Page` selbst ein.

### Sets und Artikeltabelle (Stand 25.12.2026)

- **Loses Set** (`isBundle`): schnelle Zusammenstellung ohne eigenen Bestand, gezählt werden nur die Teile. **Feste Einheit** (`isBundle` + `bundleFixed`): eigener Bestand (Anzahl Koffer); ihre Teile sind gebunden und fehlen im einzeln buchbaren Bestand. Regeln in `src/lib/sets.ts`, Bestand in `src/lib/stock.ts` (`stockLevels`, `countedPositions`). Bestand immer darüber lesen, nicht direkt aus `Article.quantity`.
- **Artikeltabelle** (`/backoffice/inventar/tabelle`): ein Artikel pro Zeile, Einfügen aus Excel, CSV-Import und -Export. Spalten, Prüfung und CSV-Abgleich in `src/lib/articleTable.ts`. Ein Import wird erst als offene Änderung gezeigt und dann gespeichert.

Alle Beispieldaten legt der Seed nur einmal an (leere Tabellen bzw. Merker in `Setting`). Danach gilt, was im Backoffice gepflegt wird.

### Kostenrechner (Stand 25.12.2026)

- `/backoffice/kalkulation` (Menü Finanzen, Recht „Angebote & Preise“): Mietpreise für Einzelgeräte, Sets und Anlagen, Personal mit Reisekosten, ganze Pakete.
- Die Formeln stehen in `src/lib/costing.ts` (Server und Client), das Laden der Daten in `src/lib/costingDb.ts`. Leere Felder rechnen mit den Vorgaben, gespeichert als JSON in `Setting` unter `kalkulation_vorgaben`.
- Preise landen erst durch einen eigenen Knopf in Artikel, Paket oder Job.
- Formulare mit mehreren Absende-Knöpfen dürfen kein Feld namens `id` haben, sonst geht der Wert des geklickten Knopfs verloren.

### Materialkosten und Abos (Stand 28.12.2026)

- **RunningCost** hält laufende Gerätekosten (`KOSTEN`, auf der Artikelseite unter „Kosten“) und Abos (`ABO`, unter `/backoffice/materialkosten/abos`). `per` und `every` bilden den Rhythmus ab, vom Vermietungstag bis alle 5 Jahre. Abos ohne Artikel gelten für alle Jobs.
- **Vorrang je Kostenart:** Einträge in den Stammdaten, dann der Jahreswert aus dem Kostenrechner, dann die Schätzung aus den Vorgaben.
- **Plan** (`jobMaterialCost`, Finanzen im Job): Jahreskosten geteilt durch die erwarteten Miettage, Abos ohne Gerät durch „Veranstaltungstage pro Jahr“ aus den Vorgaben.
- **Tatsächlich** (`materialReport`, Auswertungen → Materialkosten): Jeder Artikel legt die Kosten des Jahres auf die Miettage durchgeführter Jobs um. Der Rest erscheint als „Ohne Einsatz“. Summe auf Jobs plus „Ohne Einsatz“ ergibt immer die Gesamtkosten.
- Das sind rechnerische Kosten. Bezahlte Rechnungen für Geräte, Wartung und Abos dürfen im Job nicht zusätzlich abgezogen werden.
### Eingangsrechnungen und Ergebnis (Stand 28.12.2026)

- `/backoffice/eingangsrechnungen` (Menü Finanzen → Rechnungen, eigenes Recht „Einkauf & Eingangsrechnungen“). Hochladen als PDF, XML oder Foto; der Beleg liegt in der Datenbank (`PurchaseFile`) und ist damit im Backup.
- **Auslesen** ohne KI in `src/lib/einvoice.ts`: XRechnung (UBL, CII) und ZUGFeRD vollständig, bei normalen PDFs Vorschläge nach Mustern aus dem Text. Scans und Fotos trägt man von Hand ein.
- Eine Rechnung zählt erst, wenn sie geprüft ist (`CHECKED` in `src/lib/purchasesDb.ts`).
- **Keine Doppelzählung:** Eine Rechnungszeile kann geplante Jobkosten ersetzen (`PurchaseLine.covers`), dann zählt in `jobCalc` und in der Auswertung nur die Rechnung. Nur Kostenarten mit `job: true` (`src/lib/purchases.ts`) lassen sich Jobs zuordnen. Geräte, Wartung und Abos verteilt allein die Materialkosten-Umlage.
- **In den Bestand übernehmen:** `stockPurchaseLine` bucht eine geprüfte Zeile (Geräte, Kabel/Verbrauch) über `stockBooking.ts`, höchstens einmal (`PurchaseLine.stockedAt`). Kaufpreis und Kaufdatum am Gerät kommen aus der Rechnung.
- **Auswertung „Einnahmen & Ausgaben“:** `src/lib/ledger.ts`. Kaufpreise im Inventar zählen dort nie als Ausgabe.

### Auftraggebermappe (Stand 27.12.2026)

- Eine Mappe je Angebot: Kurztext, Inhalt, Beistellungen mit Bestätigung, Angebot, Material, Pläne, LED-Daten. Inhalt baut `buildFolder` in `src/lib/folderDb.ts`, Anzeige `src/components/FolderSheet.tsx` (Kunde `/angebot/[token]`, Backoffice `/backoffice/angebote/[id]/mappe`). Interne Gerätelisten werden vor der Ausgabe entfernt.
- **Bestätigung:** Der Kunde bestätigt genau den Stand, den er sieht (Prüfsumme im Formular). Der Stand wird in `Offer.accepted` gespeichert und danach immer angezeigt.
- **Beistellungen:** Vorlagen unter `/backoffice/daten/beistellungen`, je Job in `JobNeed`.
- **Aussehen und Texte** unter Gestaltung → Dokumente & PDFs. Aufbau und Texte werden mit der Bestätigung eingefroren, nur Farben, Logo und Briefpapier folgen der aktuellen Gestaltung.
- **PDF** entsteht im Browser (`src/lib/pdf.ts`): Jedes `data-doc-page` beginnt auf einer neuen Seite, Links bleiben klickbar.
- **Automatische Mails** (`src/lib/autoMail.ts`) nach einer Anfrage und nach der Bestätigung, höchstens drei je Adresse und Stunde.
- **Kundenportal** (`src/lib/portal.ts`): Der Link entsteht automatisch mit der Anfrage oder der Angebotsfreigabe und steht in den Kundenmails und in der Mappe. Sperrt das Büro das Portal, wird kein neuer Link angelegt. Dateien aus dem Büro sind erst nach der Freigabe sichtbar (`CustomerFile.visibleToCustomer`).

### Bestand: Einzelgeräte und Mengen (Stand 28.12.2026)

- `Article.tracking`: **EINZEL** = jedes Stück ist ein `InventoryUnit` (Seriennummer, Kaufdatum, Kaufpreis netto), der Bestand ist die Anzahl der Geräte. **MENGE** = nur Stückzahl, Zu- und Abgänge stehen in `StockMovement`. Vorgabe für neue Artikel: Geräte einzeln, alles andere als Menge.
- **Schreiben** nur über `src/lib/stockBooking.ts` (`addUnits`, `bookQuantity`, `changeTracking`), nie direkt in `Article.quantity`. **Lesen** über `stockLevels()`: `total` = vorhanden, `owned` = einsatzbereit, `have` = frei buchbar.
- Schäden an Mengenartikeln (`DamageReport` ohne Gerät) mindern den Bestand um `quantity`: offen oder in Reparatur nur den einsatzbereiten, ausgemustert den ganzen.
- Kaufpreise sind Stammdaten für den Kostenrechner (`purchases()` in `src/lib/tracking.ts`), keine Ausgaben in der Auswertung.

### Material bei Personen (Stand 27.12.2026)

- **PersonStock**: Artikel, die dauerhaft bei einer Person liegen (`/backoffice/inventar/personen`, Personalakte, Artikelseite). Sie bleiben Inventar, sind aber nicht frei buchbar. Je Eintrag lässt sich festlegen, bei welchen Positionen sie mitkommen; leer bedeutet bei allen.
- **Position mit eigenem Material** (`Position.bringsGear`): legt den Platzhalter „… mit Material“ an (`Article.crewPositionId`), der in Anlagen, Add-ons und Jobs gehört. Mit der Zusage hängt `applyGear` (`src/lib/gear.ts`) das Material unter den Platzhalter, bei Absage oder Rückzug entfernt `clearGear` es.
- Solche Job-Positionen tragen `staffRequestId`. Sie sind intern, zählen in `stockOverview` nur gegen den Bestand bei der Person und stehen auf der Packliste, nicht auf dem Lieferschein.

### Beschäftigungsart und Hinweis in der Team-App (Stand 28.12.2026)

- **Beschäftigungsart** (`User.employment`, Arten in `src/lib/employment.ts`): Festangestellt, Minijobber, Freier Mitarbeiter. Immer über `employmentOf()` lesen, das versteht auch alte Freitexte. Filter und Sortierung in der Mitarbeiterliste.
- **Hinweis** (`/backoffice/personal/hinweis`, Setting `app_hinweis`): Text, Abstand in Tagen und betroffene Beschäftigungsarten. Vorschlagstext in `src/lib/notice.ts`.
- **Prüfung an einer Stelle:** `requireUser()` leitet jede Seite und Aktion unter `/app` nach `/hinweis` um, solange die Bestätigung fehlt, abgelaufen ist oder der Text geändert wurde. Die Adresse kommt über `PATH_HEADER` aus der Middleware. Neue App-Seiten brauchen nur `requireUser()`.
- **Nachweis:** `NoticeConfirmation` speichert Zeitpunkt und bestätigten Wortlaut, sichtbar in der Personalakte.
### Checklisten (Stand 28.12.2026)

- **Vorlagen** (`/backoffice/daten/checklisten`) gelten auf drei Arten: „In jedem Auftrag“ (`auto`), persönlich je Position (`positionId`) oder nur bei Auswahl im Job. Jeder Job bekommt eine eigene Kopie; Änderungen an der Vorlage wirken nur auf neue Jobs.
- **Anlegen:** `ensureChecklists()` in `src/lib/checklists.ts` ergänzt fehlende Listen beim Öffnen der Seiten, sobald ein Job Auftrag ist oder jemand zugesagt hat. Im Job entfernte Listen bleiben als `removed` gespeichert und kommen nicht wieder.
- **Orte:** Job-Reiter „Checklisten“, Übersicht `/backoffice/checklisten`, Schritt „Checklisten“ in der Jobliste, Team-App `/app/checklisten` sowie Startseite und Projektseite der App.
### Schäden melden und benachrichtigen (Stand 28.12.2026)

- Meldung in der Team-App (`/app/schaden`), im Backoffice und über „beschädigt“ beim Rückgabe-Scan. Formular für beide Seiten: `src/components/DamageForm.tsx`.
- Zuständiges Team und Empfänger bestimmt `src/lib/damage.ts` nach festen Regeln: Lagerort des Geräts, Person mit dem Gerät, Herkunft im Job, einziger Lagerort des Artikels, Team des Jobs. Wer meldet, kann daran nichts ändern, aber einzelne Personen zusätzlich informieren (`DamageNotice.cc`).
- Empfänger über Regeln (`DamageRule`) unter Einstellungen → **Schadensmeldungen** (`/backoffice/einstellungen/schaeden`): immer, bei Material eines Teams, bei Geräten über einem Kaufpreis oder beides zusammen. Es gelten alle passenden Regeln; passt keine, gehen Meldungen an die Admins. Ohne hinterlegten Kaufpreis greift eine Preisregel nicht.
- `DamageNotice` hält fest, wer benachrichtigt wurde und wer die Meldung geöffnet hat. Zustellung per Push, ohne Push per E-Mail (falls SMTP eingerichtet), dazu immer in der App.
