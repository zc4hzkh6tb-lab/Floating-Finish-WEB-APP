// Einfache Stammdaten, die über eine gemeinsame Bearbeitungsseite gepflegt werden.
// Jede Liste lebt in der Datenbank und ist im Backoffice unter /backoffice/daten/<key> änderbar.

import { NEED_AREAS } from "./needs";

export type FieldType = "text" | "textarea" | "number" | "float" | "bool" | "date" | "color" | "select" | "lines" | "relation" | "multi" | "icon";

export type Field = {
  name: string;
  label: string;
  type: FieldType;
  options?: [string, string][]; // select: [Wert, Anzeige]
  relation?: "package" | "addon" | "position"; // relation: Auswahl aus Tabelle
  multi?: "series"; // multi: Mehrfachauswahl
  required?: boolean;
  wide?: boolean;
  help?: string;
};

export type Entity = {
  key: string;
  model: string; // Prisma-Modellname (klein)
  title: string;
  singular: string;
  intro: string;
  fields: Field[];
  orderBy: Record<string, "asc" | "desc">[];
  titleField: string;
  hasCode?: boolean; // erzeugt beim Anlegen einen eindeutigen Code aus dem Namen
  /** Kurzinfo neben dem Titel. position: Name der verknüpften Position. */
  meta?: (row: Record<string, unknown>, position?: string) => string;
  hasActive?: boolean;
  compact?: boolean; // alle Felder in einer Zeile
};

const sort: Field = { name: "sortOrder", label: "Reihenfolge", type: "number" };
const nameF: Field = { name: "name", label: "Name", type: "text", required: true };
const address: Field[] = [
  { name: "street", label: "Straße", type: "text" },
  { name: "zip", label: "PLZ", type: "text" },
  { name: "city", label: "Ort", type: "text" },
  { name: "country", label: "Land", type: "text" },
];

export const ENTITIES: Entity[] = [
  {
    key: "veranstalter",
    model: "organizer",
    title: "Veranstalter",
    singular: "Veranstalter",
    intro: "Kunden und Vereine, die Veranstaltungen ausrichten. Lassen sich Anfragen zuordnen.",
    titleField: "name",
    orderBy: [{ name: "asc" }],
    hasActive: true,
    fields: [
      nameF,
      { name: "contactName", label: "Ansprechpartner", type: "text" },
      { name: "email", label: "E-Mail", type: "text" },
      { name: "phone", label: "Telefon", type: "text" },
      ...address,
      { name: "vatId", label: "USt-IdNr.", type: "text" },
      { name: "notes", label: "Notizen", type: "textarea", wide: true },
    ],
  },
  {
    key: "lieferanten",
    model: "supplier",
    title: "Lieferanten & Dienstleister",
    singular: "Lieferant",
    intro: "Firmen, bei denen wir Material zumieten oder Leistungen einkaufen. Für Zumietanfragen aus dem Job.",
    titleField: "name",
    orderBy: [{ name: "asc" }],
    hasActive: true,
    fields: [
      nameF,
      { name: "contactName", label: "Ansprechpartner", type: "text" },
      { name: "email", label: "E-Mail", type: "text" },
      { name: "phone", label: "Telefon", type: "text" },
      ...address,
      { name: "vatId", label: "USt-IdNr.", type: "text", help: "erkennt Eingangsrechnungen" },
      { name: "iban", label: "IBAN", type: "text" },
      { name: "services", label: "Was bekommen wir dort?", type: "textarea", wide: true, help: "z. B. Kameras, LED-Wände, Stromaggregate" },
      { name: "notes", label: "Notizen", type: "textarea", wide: true },
    ],
  },
  {
    key: "locations",
    model: "location",
    title: "Locations",
    singular: "Location",
    intro: "Veranstaltungsorte mit den Infos, die wir für Aufbau und Technik brauchen.",
    titleField: "name",
    orderBy: [{ name: "asc" }],
    hasActive: true,
    fields: [
      nameF,
      ...address,
      { name: "contactName", label: "Ansprechpartner vor Ort", type: "text" },
      { name: "phone", label: "Telefon", type: "text" },
      { name: "power", label: "Strom", type: "textarea", help: "Anschlüsse, Absicherung, Lage" },
      { name: "internet", label: "Internet", type: "textarea" },
      { name: "trackInfo", label: "Bahn / Gelände", type: "textarea", help: "Bahnlänge, Erdwall, Regieplatz, Kabelwege" },
      { name: "notes", label: "Notizen", type: "textarea" },
    ],
  },
  {
    key: "qualifikationen",
    model: "qualification",
    title: "Qualifikationen",
    singular: "Qualifikation",
    intro: "Was Mitarbeitende können oder nachweisen (z. B. Drohnenführerschein, Elektrofachkraft).",
    titleField: "name",
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    hasActive: true,
    compact: true,
    fields: [nameF, sort],
  },
  {
    key: "fuehrerscheine",
    model: "licenseClass",
    title: "Führerscheinklassen",
    singular: "Führerscheinklasse",
    intro: "Führerscheinklassen für die Personalakte.",
    titleField: "name",
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    hasActive: true,
    compact: true,
    fields: [nameF, sort],
  },
  {
    key: "positionen",
    model: "position",
    title: "Positionen",
    singular: "Position",
    intro: "Positionen, die bei einem Job besetzt werden können (Regie, Kamera, Sprecher …). „Bringt eigenes Material mit“ passt z. B. für Startkamera oder Drohnenpilot: Es entsteht der Platzhalter „Startkamera mit Material“ für Anlagen, Add-ons und Jobs. Nach der Zusage steht dort das Material, das bei der Person liegt.",
    titleField: "name",
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    hasActive: true,
    compact: true,
    fields: [nameF, sort, { name: "bringsGear", label: "Bringt eigenes Material mit", type: "bool" }],
  },
  {
    key: "artikelkategorien",
    model: "articleCategory",
    title: "Artikelkategorien",
    singular: "Kategorie",
    intro: "Kategorien für das Inventar.",
    titleField: "name",
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    compact: true,
    fields: [nameF, sort],
  },
  {
    key: "regeln",
    model: "bookingRule",
    title: "Buchungsregeln",
    singular: "Regel",
    intro:
      "Abhängigkeiten in der Buchung. „Mindestpaket“: Bei diesen Serien sind kleinere Pakete gesperrt. „Eigenes Angebot“: Bei dieser Kombination bekommt der Kunde einen Hinweis, die Anfrage wird trotzdem vollständig abgefragt und markiert. Geprüft wird jeder Tag für sich: Der aufwendigste Tag bestimmt das Paket für die ganze Veranstaltung.",
    titleField: "name",
    orderBy: [{ sortOrder: "asc" }],
    hasActive: true,
    fields: [
      nameF,
      { name: "type", label: "Art", type: "select", options: [["MIN_PACKAGE", "Mindestpaket"], ["CUSTOM_OFFER", "Eigenes Angebot nötig"]] },
      { name: "seriesCodes", label: "Serien", type: "multi", multi: "series", wide: true },
      { name: "matchAll", label: "Nur wenn ALLE gewählten Serien am selben Tag dabei sind (sonst reicht eine)", type: "bool", wide: true },
      { name: "packageId", label: "Mindestpaket (nur bei Art Mindestpaket)", type: "relation", relation: "package" },
      { name: "message", label: "Hinweis für den Kunden", type: "textarea", required: true, wide: true },
      sort,
    ],
  },
  {
    key: "led-bespielung",
    model: "ledPlayoutOption",
    title: "LED-Bespielung",
    singular: "Bespielungsart",
    intro: "Auswahl im LED-Schritt der Buchung. Ein verknüpftes Add-on wird automatisch für alle Tage mitgebucht.",
    titleField: "name",
    orderBy: [{ sortOrder: "asc" }],
    hasActive: true,
    hasCode: true,
    fields: [
      nameF,
      { name: "description", label: "Erklärung für den Kunden", type: "textarea", wide: true },
      { name: "addonId", label: "Bucht automatisch Add-on", type: "relation", relation: "addon" },
      sort,
    ],
  },
  {
    key: "plan-symbole",
    model: "planSymbol",
    title: "Plan-Symbole",
    singular: "Symbol",
    intro:
      "Symbole für den Plan-Editor. Symbole mit gleichem Kürzel werden gemeinsam durchnummeriert: Alle Kameras mit „K“ ergeben K1, K2, K3 … egal ob bemannt, fest oder PTZ. „Linie“ zeichnet Kabelwege, jede Kabelart mit eigener Farbe und Linienart. Welche Symbole ein Team im Editor sieht, legst du unter Einstellungen → Symbol-Sets fest.",
    titleField: "name",
    orderBy: [{ sortOrder: "asc" }],
    hasActive: true,
    fields: [
      nameF,
      { name: "prefix", label: "Kürzel für Nummer (z. B. K → K1, K2 …)", type: "text" },
      { name: "color", label: "Farbe", type: "color" },
      { name: "kind", label: "Art", type: "select", options: [["POINT", "Symbol"], ["LINE", "Linie (Kabelweg)"]] },
      { name: "lineStyle", label: "Linienart (nur bei Linie)", type: "select", options: [["solid", "durchgezogen"], ["dashed", "gestrichelt"], ["dotted", "gepunktet"], ["dashdot", "Strich-Punkt"]] },
      sort,
      { name: "shape", label: "Zeichnung (nur bei Art Symbol)", type: "icon", wide: true },
    ],
  },
  {
    key: "checklisten",
    model: "checklistTemplate",
    title: "Checklisten-Vorlagen",
    singular: "Vorlage",
    intro: "Hier legst du fest, was abgehakt werden soll. „In jedem Auftrag“ kommt von selbst dazu, mit einer Position bekommt jede Person mit dieser Aufgabe ihre eigene Liste, alles andere wählst du im Job aus. Das Team hakt in der App unter „Checklisten“ ab. Änderungen gelten für neue Jobs, vorhandene Listen bleiben. Für freie Mitarbeiter am besten nur Material, Übergabe und Sicherheit aufnehmen, keine Vorgaben zur Arbeitsweise.",
    titleField: "name",
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    hasActive: true,
    meta: (r, position) => `${(r.items as string[]).length} Punkte · ${position ? `persönlich für: ${position}` : r.auto ? "in jedem Auftrag" : "nur wenn im Job ausgewählt"}`,
    fields: [nameF, sort, { name: "auto", label: "In jedem Auftrag (fürs ganze Team)", type: "bool" }, { name: "favorite", label: "★ Im Job oben zur Auswahl", type: "bool" }, { name: "positionId", label: "Persönlich für Position", type: "relation", relation: "position", help: "jede Person mit dieser Aufgabe hakt ihre eigene Liste ab" }, { name: "items", label: "Punkte (einer pro Zeile)", type: "lines", wide: true }],
  },
  {
    key: "beistellungen",
    model: "needTemplate",
    title: "Beistellungen des Auftraggebers",
    singular: "Beistellung",
    intro: "Was der Auftraggeber stellen muss: Strom, Wasser, Internet, Platz. Passende Zeilen kommen beim Erstellen eines Angebots in den Job und stehen in der Auftraggebermappe. Ohne Bedingung gilt eine Zeile immer. Strom und Ballast je LED-Wand stehen unter LED-Größen.",
    titleField: "name",
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    hasActive: true,
    fields: [
      { name: "name", label: "Was wird gebraucht?", type: "text", required: true },
      { name: "area", label: "Bereich", type: "select", options: Object.entries(NEED_AREAS) },
      { name: "amount", label: "Menge / Leistung", type: "text", help: "z. B. 1 × CEE 16 A" },
      { name: "place", label: "Wo?", type: "text" },
      { name: "packageId", label: "Nur bei Paket", type: "relation", relation: "package" },
      { name: "addonId", label: "Nur bei Add-on", type: "relation", relation: "addon" },
      sort,
      { name: "ledOnly", label: "Nur, wenn wir eine LED-Wand mitbringen", type: "bool", wide: true },
    ],
  },
  {
    key: "kalendergruppen",
    model: "calendarGroup",
    title: "Kalendergruppen",
    singular: "Kalendergruppe",
    intro: "Gruppen für gemeinsame Termine, jede mit eigener Farbe. Termine einer inaktiven Gruppe werden nirgends angezeigt. Eine Gruppe mit Terminen wird beim Löschen nur inaktiv gesetzt.",
    titleField: "name",
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    hasActive: true,
    compact: true,
    fields: [
      nameF,
      { name: "color", label: "Farbe", type: "color" },
      sort,
      { name: "teamCanAdd", label: "Mitarbeiter dürfen eintragen", type: "bool" },
      { name: "external", label: "Fremde Veranstaltungen (Blocker)", type: "bool" },
    ],
  },
];

export const entityByKey = (k: string) => ENTITIES.find((e) => e.key === k);
