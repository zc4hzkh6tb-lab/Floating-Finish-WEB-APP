# Übergabe: Floating-Finish-Plattform

Stand: 11.12.2026 · Branch `main` (letzter Commit „Paket F: Wiedervorlagen …“)

Dieses Dokument ist für ein Team oder eine KI-Instanz gedacht, die **weitere Tools/Module** in die Plattform einbauen soll. Es beschreibt Zweck, Architektur, Konventionen und den genauen Weg, ein neues Modul sauber anzubinden. Die kurze Bedienungs- und Deploy-Anleitung steht zusätzlich in der [README](README.md).

---

## 1. Zweck und Kontext

Floating Finish ist ein Dienstleister für **Livestreams von Tractor-Pulling-Veranstaltungen**. Serien: **DTTO, NTTM, ETPC, GP** (Gardenpulling) und **ATPI** (Italien). Begriffe aus der Praxis: *VA* = Veranstaltung, *Bahn*, *Erdwall*, *Bremswagen*, *Klassen* (z. B. 3,5 t).

Die Plattform besteht aus drei Teilen in **einer** Next.js-App:

| Teil | Pfad | Nutzer | Zweck |
|---|---|---|---|
| Buchungstool (öffentlich) | `/buchen`, `/buchen/schnell` | Veranstalter/Kunden | VA-Daten → Grundsetup per Fragen → Add-ons je Tag → LED-Wand (nur wenn gebucht) → Anfrage |
| Backoffice | `/backoffice/...` | 5–10 Büro-Nutzer | Anfragen → Angebot/Auftrag, Positionen, Kalkulation, Material/Dispo, Personal, Pläne, Rechnungen, Auswertungen |
| Team-App (PWA) | `/app/...` | 20–30 Mitarbeiter/Freelancer | Eigene Jobs, Kalender (iCal), Chat mit Push, Checklisten, Pläne, Karte, Verfügbarkeit, Schadensmeldung, Scan |
| Kundenportal / Online-Angebot | `/portal/[token]`, `/angebot/[token]` | Kunde per Link | Angebot online annehmen (Unterschrift), Dateien hochladen, Ablauf sehen |

Leitbild: Es soll sich wie **professionelle Veranstaltungstechnik-Software** anfühlen (Rentman/EventWorks-Niveau), auch bei 300–400 Positionen je Job übersichtlich.

**Ausdrücklich nicht gewünscht:** Stundenerfassung/Stundenzettel. Freelancer werden über **Honorar je Einsatz** abgerechnet.

---

## 2. Tech-Stack

- **Next.js 15.5** (App Router, Server Components, Server Actions), **React 19**, **TypeScript** (strict)
- **Tailwind CSS 4** (dunkles UI, Akzentfarbe `amber-500`)
- **Prisma 6** + **PostgreSQL** (gehostet bei **Supabase**, Gratis-Stufe). Supabase wird **nur als Postgres** genutzt – kein Supabase-Auth, kein Supabase-Storage, kein Supabase-JS-Client.
- **Zod** für Eingabeprüfung (v. a. öffentliche APIs)
- Auth: eigenes Login, **JWT-Cookie** (`jose`, Cookie `ff_session`, 30 Tage), Passwörter mit `bcryptjs`
- Push: `web-push` (VAPID), Service Worker `public/sw.js`
- Mail: `nodemailer` (SMTP)
- PDF: **im Browser** erzeugt (`html2canvas-pro` + `jsPDF`) – kein Server-Chrome
- Scannen: `@zxing/browser` (Kamera), Etiketten: `qrcode`
- Karte: `leaflet` (OpenStreetMap), Geocoding mit Cache-Tabelle `GeoCache`
- Hosting: **Vercel** (Projekt `floating-finish-web-app`), Cron über `vercel.json`

Uploads (Kundendateien, Fotos) liegen als `Bytes` **in der Datenbank** (max. ~4 MB je Anfrage wegen Vercel-Limit, siehe `next.config.ts`). Bei größerem Bedarf wäre Supabase Storage der nächste Schritt.

---

## 3. Ordnerstruktur

```
prisma/
  schema.prisma          Datenmodell (≈75 Modelle/Enums, deutsch kommentiert)
  migrations/            SQL-Migrationen, Name: <Zeitstempel>_<thema_deutsch>
  seed.ts                Startdaten, idempotent (legt nur an, was fehlt)
scripts/vercel-build.sh  Build auf Vercel: migrate deploy → db seed → next build
vercel.json              Cron: /api/cron/aufgaben täglich 06:00 UTC
public/sw.js             Service Worker (Push, PWA)
src/
  middleware.ts          Schützt /backoffice (ADMIN, PLANUNG) und /app (alle Angemeldeten)
  lib/                   Server-Logik ohne UI (eine Datei je Fachthema)
    db.ts                Prisma-Client (DATABASE_URL oder POSTGRES_PRISMA_URL)
    session.ts           JWT-Session (edge-tauglich)
    auth.ts              currentUser, requireUser, requireBackoffice, requireAdmin
    perms.ts             Bereiche (AREAS), Rechte-Stufen, Pfad→Bereich-Zuordnung
    gate.ts              gate(), requireArea(), queueApproval() – Rechteprüfung + Genehmigungen
    access.ts            Sichtbarkeit für Team-App (canSeeBooking, canSeeChannel)
    settings.ts          Einstellungen (Schlüssel/Wert) mit Standardwerten
    push.ts, mail.ts     Web-Push, E-Mail
    documents.ts         Dokument-Schnappschüsse (Angebot, AB, Lieferschein, Packliste, Rechnung …)
    calc.ts, pricing.ts  Kalkulation, Mietstaffel, Rabatte, Deckungsbeitrag
    stock.ts, bundles.ts, scan.ts, maintenance.ts   Material, Engpässe, Scannen, Prüfintervalle
    crew.ts, logistics.ts, geo.ts, mapdata.ts       Crew, Fahrzeuge/Fahrtzeit, Karte
    plan.ts, planIcons.tsx                          Plan-Editor-Logik und Symbole
    tasks.ts, show.ts, project.ts, booking.ts, positions.ts, articles.ts, entities.ts, masterdata.ts, quick.ts, labels.ts, chat.ts
  components/            Geteilte Client-Komponenten (PlanEditor, Scanner, SignaturePad, PhotoInput, MailDoc, SpeedTest)
  app/
    buchen/              Öffentliche Buchungsstrecke (BookingWizard)
    backoffice/          Backoffice-Seiten + *-actions.ts (Server Actions je Thema)
      layout.tsx         Navigation (Gruppen), blendet Menüpunkte nach Rechten aus
      approval-actions.ts  Genehmigungen: Modul-Map aller genehmigungsfähigen Aktionen
      ui.tsx             UI-Bausteine: Page, Card, L (Label), Check, SaveButton, DeleteButton, Back
      anfragen/[id]/     Job-Seite mit Tabs (allgemein, anforderungen, positionen, kalkulation, personal, team, sendung, plaene …)
      daten/[key]/       Generische Stammdatenlisten (Locations, Lieferanten, Qualifikationen …) via lib/entities.ts
    app/                 Team-App (PWA), ui.tsx mit H, Box, Empty
    api/                 Route Handler: anfragen, schnellanfrage, ical/[token], cron/aufgaben, speedtest
    portal/[token], angebot/[token], dateien/[id]   Kunden-Links und Dateiauslieferung
```

---

## 4. Datenmodell (die wichtigsten Modelle)

Alles in `prisma/schema.prisma`. Kern ist **`BookingRequest` = der Job** (Anfrage, Angebot und Auftrag sind derselbe Datensatz in verschiedenen Phasen).

| Bereich | Modelle |
|---|---|
| Job | `BookingRequest` (Status-Enum `BookingStatus`: SCHNELLANFRAGE → ANFRAGE → ANGEBOT → BESTAETIGT → IN_PLANUNG → GEPLANT → DURCHGEFUEHRT → ABGERECHNET, oder ABGESAGT), `BookingDay`, `BookingSeries`, `BookingAddon(Day)`, `LedWallRequest`, `BookingEvent` (Historie), `BookingTime` (Zeitplan) |
| Buchungstool-Stammdaten | `Series`, `SeriesEvent` (Serientermine), `Package`, `PackageAddon`, `PackageExcludedAddon`, `Addon`, `AddonGroup`, `AddonCategory`, `VehicleClass`, `LedSize`, `LedPlayoutOption`, `CustomQuestion`, `BookingRule` |
| Positionen & Finanzen | `JobPosition` (Baum mit Unterpositionen, Rabatt, „nicht drucken“), `JobCost`, `Offer`/`OfferItem` (Versionen/Varianten, Online-Annahme), `Invoice`, `Payment`, `Document` (Schnappschuss), `MailLog` |
| Material | `ArticleCategory` (Baum mit Nummernkreisen), `Article`, `BundleItem`, `InventoryUnit` (Einzelgerät, `UnitStatus`), `ScanEvent`, `DamageReport`, `MaintenanceTask`, `Rig`/`RigItem` (Anlagen), `AddonArticle`, `MaterialItem`, `Supplier`, `DispoBoard` |
| Personal | `User` (= Personal; Zugang optional), `AccessRole`, `ChangeRequest`, `StaffRequest(Day)`, `CrewTeam`, `Position`, `Qualification`, `LicenseClass`, `Unavailability`, `Vehicle`, `JobVehicle` |
| Pläne | `Plan` (Vorlage oder im Job), `PlanSymbol`, `PlanSymbolSet` |
| Team-App | `ChatChannel`, `ChatMessage`, `ChatRead`, `PushSub`, `Note`, `ChecklistTemplate`, `Checklist`, `ChecklistItem` |
| Sendung/Kunde | `RundownItem` (Sendeablauf), `TechCheck`, `CustomerFile`, `Organizer`, `Location` |
| Sonstiges | `Task` (Wiedervorlagen), `Setting` (Schlüssel/Wert), `GeoCache` |

---

## 5. Rollen und Rechte

**Drei Zugangsarten** (`enum Role`):

- `ADMIN` – Systemadmin, darf alles, inkl. Zugänge vergeben und Genehmigungen erteilen. **Nur der Admin weist einer Person einen Zugang zu.**
- `PLANUNG` – Backoffice. Rechte je Bereich über eine **Rechte-Rolle** (`AccessRole.perms`). Ohne Rechte-Rolle: alles außer Zugänge.
- `TEAM` – nur Team-App (`/app`): eigene Jobs, Kalender, Chat, Karte, Checklisten. **Sieht keine Stammdaten** von Veranstaltern/Personal.

**Bereiche** (`AREAS` in `src/lib/perms.ts`): `jobs`, `angebote`, `plaene`, `material`, `kontakte`, `personal`, `buchungstool`, `auswertungen`, `einstellungen` (+ `system` = nur Admin).

**Stufen je Bereich:** `NONE` (kein Zugriff) · `VIEW` (nur sehen) · `REQUEST` (bearbeiten mit Genehmigung) · `EDIT` (bearbeiten).

Ablauf bei `REQUEST`: `gate()` speichert die Aktion samt Formulardaten als `ChangeRequest`; der Admin genehmigt unter *System → Genehmigungen*, dann führt `approval-actions.ts` die gespeicherte Server-Aktion mit `runApproved()` aus. Datei-Uploads können nicht genehmigt werden (werden abgewiesen). Zusätzlich gibt es `queueApproval()` für fachliche Freigaben unabhängig von der Stufe (z. B. Rabatt über X %, Einstellung `rabatt_freigabe`).

---

## 6. Konventionen

- **Sprache:** Oberfläche, Kommentare, Commit-Nachrichten, Migrationsnamen und URL-Pfade **deutsch** (`/backoffice/inventar`, `20261204013208_tasks_mail`). Bezeichner im Code meist englisch (`saveVehicle`, `Booking…`).
- **Server Actions statt eigener API:** Formulare rufen Server Actions (`"use server"`) mit `FormData` auf. Helfer pro Datei: `str(f, k)`, `num(f, k)`. Nach Änderungen `revalidatePath(...)`.
- **Jede ändernde Backoffice-Aktion beginnt mit `gate(bereich, "modul.funktion", "Beschriftung", ...args)`.** Der zweite Parameter muss exakt zum Eintrag in der Modul-Map passen.
- **Jede Backoffice-Seite** prüft Leserechte mit `await requireArea("bereich")` (gibt `level` zurück → Bearbeiten-Knöpfe nur bei `EDIT`/`REQUEST` zeigen).
- **Team-App-Aktionen** nutzen `requireUser()` und prüfen Sichtbarkeit über `lib/access.ts` (`canSeeBooking`, `canSeeChannel`).
- **Öffentliche Endpunkte** (`/api/...`, `/buchen`, Token-Links) validieren mit Zod bzw. prüfen den Token; nichts Internes ausliefern.
- **Logik in `src/lib/<thema>.ts`**, Seiten bleiben schlank. Server-only-Dateien importieren `"server-only"`.
- **Einstellungen** neu? In `SETTINGS` (`src/lib/settings.ts`) mit Label und Standardwert eintragen – erscheint automatisch unter *Einstellungen*.
- **Stammdaten-Listen** (einfache Tabellen mit Name/Feldern) möglichst über `lib/entities.ts` + `/backoffice/daten/[key]` statt eigener Seite; Bereich in `DATEN` in `perms.ts` eintragen.
- **Seed idempotent:** nur anlegen, was fehlt (`findFirst` → `create`) oder über Merker in `Setting`. Der Seed läuft bei **jedem** Vercel-Build.
- **Listen sortierbar** (Spaltenköpfe), Status als Badge (`StatusBadge.tsx`), Druckansichten über `PrintButton`/`DocHeader`.
- **Nicht vorhanden:** automatische Tests. Qualitätssicherung bisher: `npm run lint`, `npx tsc --noEmit`, `npm run build` und manueller Test durch Cedrik nach jedem Push.

---

## 7. Lokal starten

Voraussetzung: Node.js 20+, PostgreSQL (lokal oder Supabase-Connection-String).

```bash
cp .env.example .env          # DATABASE_URL, BACKOFFICE_USER, BACKOFFICE_PASSWORD eintragen
npm install                   # führt prisma generate aus
npx prisma migrate deploy
npm run db:seed
npm run dev                   # http://localhost:3000
```

Erster Login unter `/login`: Gibt es noch keinen Nutzer, wird mit `BACKOFFICE_USER`/`BACKOFFICE_PASSWORD` automatisch ein Admin angelegt.

### Umgebungsvariablen

| Variable | Pflicht | Zweck |
|---|---|---|
| `DATABASE_URL` | ja (oder Supabase-Integration) | Postgres. Auf Vercel alternativ `POSTGRES_PRISMA_URL` / `POSTGRES_URL_NON_POOLING` aus der Supabase-Integration |
| `BACKOFFICE_USER`, `BACKOFFICE_PASSWORD` | ja | Erster Admin |
| `AUTH_SECRET` | dringend empfohlen | Signatur der Session-Cookies |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `MAIL_BCC` | für Mailversand | E-Mail aus dem System |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | für Push | Web-Push (Team-App, Erinnerungen) |
| `CRON_SECRET` | für Cron | Schützt `/api/cron/aufgaben` |

Ob Mail/Push/Cron eingerichtet sind, zeigt *Einstellungen → Dienste*.

---

## 8. Deployen

- **Vercel** baut jeden Push. Build-Befehl ist `vercel-build` → `scripts/vercel-build.sh`: `prisma migrate deploy` → `prisma db seed` → `next build`. **Migrationen laufen also automatisch beim Deploy** – eine fehlerhafte Migration bricht den Build ab.
- Datenbank über **Vercel → Storage → Supabase** verbunden (setzt `POSTGRES_*` automatisch).
- Neue Migration lokal erzeugen: `npx prisma migrate dev --name <thema_deutsch>` und die SQL-Datei mit committen.
- Arbeitsweise bisher: Arbeit auf Feature-Branch, dann nach `main`; Cedrik testet auf der Vercel-Vorschau und gibt Rückmeldung. Server/Kosten für den Produktivbetrieb sind **noch nicht entschieden** (bewusst erst nach dem Testen).

---

## 9. Stand der Umsetzung

Umgesetzt (Runden 1–5 und Ausbau-Pakete A–F):

- **Buchungstool:** VA-Daten mit Klassen-Vorschlägen und Adresssuche, Serien-Chips in Serienfarbe, Grundsetup über Fragen, Pakete mit enthaltenen/ausgeschlossenen Add-ons, Add-ons je Tag, LED-Wand-Seite, eigene Fragen, Regeln (Mindestpaket je Serie, Kombination → eigenes Angebot), Schnellanfrage.
- **Jobs:** Ablauf Anfrage → Angebot oder direkt Auftrag, Status, Archiv, Controlling-Liste, Bearbeiter, Kamerateam, Historie, Job-Seite mit Tabs, Job fürs nächste Jahr kopieren, Bericht nach der VA.
- **Positionen-Editor:** Kategoriebaum mit Suche, Drag-and-drop, Bausteine (Überschrift, Zwischensumme, freie Positionen, Notiz), Unterpositionen, Bundles, Anlagen-Material (nur Mehrmenge berechnet), Rabatt und „nicht drucken“ je Position.
- **Kalkulation & Finanzen:** EK-Preise, Deckungsbeitrag, Mietstaffel, Kundenrabatte, Angebotsversionen/-varianten, Online-Annahme mit Unterschrift, Rabatt-Freigabe, Rechnungen (Anzahlung, Schluss, Gutschrift), offene Posten, CSV-Export.
- **Dokumente:** Anfrage, Angebot, AB, Lieferschein, Packliste, Zumietanfrage, Rechnung mit Projektkopf; PDF im Browser; E-Mail aus dem System mit PDF-Anhang.
- **Material:** Inventar, Einzelgeräte mit Code/Laufzeit, QR-Etiketten, Scannen beim Packen und bei Rückgabe, Schadensmeldung mit Foto, Reparaturliste, Prüfintervalle, Engpass-Warnung, Dispo-Board mit Favoriten und Zeitstrahl, Zumiete mit Lieferant und Status, Fahrzeuge mit Ladungsprüfung.
- **Personal:** Personalakte, Rechte-Rollen mit Genehmigungen, Crew-Verfügbarkeit und Crew-Planer, Honorare je Einsatz, Kamerateams, Qualifikationen, Führerscheine.
- **Pläne:** Plan-Editor mit Bahn-Vorlage (Sicherheitszonen nach DTTO-Regeln), Ebenen, Legende, Kabelarten, Abschnitte, Geräte je Symbol, Kabelverbindungen mit Längen, Kabelliste, Packliste je Abschnitt, Symbol-Sets je Team.
- **Sendung:** Sendeablauf/Rundown, Technik-Check mit Protokoll, Speedtest, Kundenportal mit Datei-Upload.
- **Organisation:** Wiedervorlagen mit Auto-Nachfassen und täglicher Push-Erinnerung, Karte (Aufträge, Anfragen, Serientermine, Team-Standorte), Serientermine, Veranstalter mit Geschäfts-/VA-Daten, Checklisten (global und je Job).
- **Team-App:** Eigene Jobs mit Zeiten, Kalender + iCal-Abo, Chats mit Ungelesen-Zähler und Push, Notizen, persönliche Checklisten je Position, Karte, Verfügbarkeit, Schadensmeldung, Scan, Plan-Ansicht, Sendeablauf, Technik-Check, Profil/Passwort.

---

## 10. Offene Punkte

- **Echte Pakete, Preise, LED-Größen** und „vor Ort benötigt“-Hinweise sind noch Platzhalter (Seed-Beispieldaten).
- **Buchungsstrecke vereinfachen** (Wunsch von Cedrik, noch nicht konkretisiert).
- **Externes Partnermaterial** von Dienstleistern vollständig abbilden (Zumiete ist da, Partner-Katalog fehlt).
- **Buchhaltungs-Export** DATEV/lexoffice (bisher nur CSV).
- **Briefpapier/Layout** der Dokumente final gestalten.
- **Env-Variablen in Vercel** setzen, falls noch nicht geschehen: SMTP_*, MAIL_FROM, CRON_SECRET, VAPID-Keys, AUTH_SECRET.
- **Produktiv-Hosting** entscheiden (aktuell Gratis-Stufen); Dateien ggf. aus der DB in Supabase Storage verlagern.
- **Keine automatischen Tests** – bei größeren Erweiterungen sinnvoll, mindestens für `lib/calc.ts`, `lib/pricing.ts`, `lib/stock.ts`.
- README-Abschnitt „Login und Rollen“ ist teilweise veraltet (Rechte-Rollen fehlen dort) – dieses Dokument ist maßgeblich.

---

## 11. Neues Tool/Modul anbinden – Checkliste

Beispiel: ein neues Modul „Grafiken“ im Backoffice.

1. **Datenmodell** in `prisma/schema.prisma` ergänzen (deutsche `///`-Kommentare). Bezug zum Job über `bookingId` → `BookingRequest` mit `onDelete: Cascade`. Dann `npx prisma migrate dev --name grafiken`.
2. **Logik** in `src/lib/grafiken.ts` (mit `import "server-only"` wenn nur Server).
3. **Bereich wählen**: passt es zu einem bestehenden Bereich in `AREAS` (`src/lib/perms.ts`)? Sonst neuen Bereich ergänzen (Schlüssel, Label, Beschreibung) – er erscheint dann automatisch in der Rechte-Rollen-Verwaltung. Bestehende Rechte-Rollen haben für neue Bereiche `NONE`, bis der Admin sie setzt.
4. **Pfad zuordnen**: in `areaForPath()` den ersten Pfadteil (`grafiken: "jobs"`) eintragen. Ohne Eintrag ist die Seite für alle Backoffice-Nutzer sichtbar.
5. **Seite** `src/app/backoffice/grafiken/page.tsx`: `const { level } = await requireArea("jobs");`, UI mit `Page`, `Card`, `L`, `SaveButton` aus `../ui`.
6. **Server Actions** `src/app/backoffice/grafiken/actions.ts` (oder `grafik-actions.ts`): `"use server"`, erste Zeile jeder ändernden Funktion `await gate("jobs", "grafiken.saveGrafik", "Grafik speichern", f);`.
7. **Genehmigungen registrieren**: in `src/app/backoffice/approval-actions.ts` `import * as grafiken from "./grafiken/actions";` und in `MODULES` aufnehmen. Der Präfix (`grafiken.`) im gate-Aufruf muss dem Schlüssel in `MODULES` entsprechen.
8. **Navigation**: Menüpunkt in `groups` in `src/app/backoffice/layout.tsx` ergänzen (wird nach Rechten automatisch ausgeblendet).
9. **Im Job als Tab?** In `src/app/backoffice/anfragen/[id]/page.tsx` in `TABS` eintragen und eine `Tab…`-Komponente rendern.
10. **Team-App-Anteil?** Seite unter `src/app/app/...`, Zugriff mit `requireUser()` + `canSeeBooking()`; Team-Nutzer dürfen nur ihre eigenen Jobs sehen.
11. **Öffentlich/extern?** Route Handler unter `src/app/api/...` mit Zod-Prüfung bzw. Token; Middleware schützt nur `/backoffice` und `/app`.
12. **Einstellungen** in `SETTINGS`, **Startdaten** idempotent in `prisma/seed.ts`, **neue Env-Variablen** in `.env.example`, README und *Einstellungen → Dienste* aufnehmen.
13. **Prüfen:** `npm run lint`, `npx tsc --noEmit`, `npm run build`; als Nutzer mit Rechte-Rolle `VIEW`/`REQUEST` testen, ob Bearbeiten gesperrt bzw. zur Genehmigung eingereicht wird.
14. **Push** auf Branch, Vercel-Vorschau an Cedrik zum Testen; erst nach seinem OK auf `main`.

### Externe Tools (eigene App, nicht im Repo)

Es gibt **keine öffentliche REST-API** für interne Daten. Optionen für ein separates Tool:
- Direkt dieselbe Supabase-Postgres-DB lesen (nur lesend empfohlen; Tabellennamen = Prisma-Modellnamen, z. B. `"BookingRequest"`).
- Oder hier neue Route Handler unter `src/app/api/...` mit eigenem Token (wie `CRON_SECRET`) anlegen – bevorzugt, weil Rechte und Logik zentral bleiben.
- iCal-Feed je Nutzer existiert bereits: `/api/ical/[token]`.

---

## 12. Arbeitsweise mit Cedrik

- Kommunikation **auf Deutsch**, kurz und verständlich; Cedrik ist kein Entwickler.
- Er testet jeden Stand selbst und schickt Nachträge; diese werden der Reihe nach abgearbeitet.
- Vorgehen: Stufe für Stufe, zügig; nach jedem Paket pushen und kurz berichten (mit Screenshots).
- Erst kostenlos testen, dann über Server/Kosten entscheiden.
