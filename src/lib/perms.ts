// Bereiche und Rechte-Stufen für Backoffice-Zugänge. Wird auf Server und Client genutzt.
import type { Role } from "@prisma/client";

export const AREAS = [
  ["jobs", "Jobs & Anfragen", "Job-Seiten, Status, Material, Personalanfragen, Pläne im Job"],
  ["angebote", "Angebote & Preise", "Angebote erstellen, ändern, versenden, Kostenrechner"],
  ["einkauf", "Einkauf & Eingangsrechnungen", "Rechnungen von Lieferanten erfassen, prüfen, bezahlen; Einnahmen & Ausgaben in den Auswertungen"],
  ["plaene", "Vorlagen & Plan-Symbole", "Event-Vorlagen, Plan-Vorlagen, Checklisten-Vorlagen, Plan-Symbole"],
  ["material", "Inventar & Anlagen", "Artikel, Geräte, Anlagen, Artikelkategorien"],
  ["kontakte", "Veranstalter, Locations, Lieferanten", "Kundendaten, Veranstaltungsorte, Zumiet-Partner"],
  ["personal", "Personal & Teams", "Personalakte, Kamerateams, Positionen, Qualifikationen"],
  ["buchungstool", "Buchungstool", "Gestaltung der Kundenseiten, Pakete, Add-ons, Regeln, Serien, Klassen, LED, eigene Fragen"],
  ["werbung", "Werbungstool", "Eigener Bereich: Werbeflächen, Werbeanfragen, Texte der Werbeseite"],
  ["auswertungen", "Auswertungen", "Zahlen und Statistiken"],
  ["einstellungen", "Einstellungen", "Firmendaten und Texte"],
] as const;
export type Area = (typeof AREAS)[number][0];
export const AREA_LABEL = Object.fromEntries(AREAS.map(([k, l]) => [k, l])) as Record<Area, string>;

export const LEVELS = ["NONE", "VIEW", "REQUEST", "EDIT"] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_LABEL: Record<Level, string> = { NONE: "kein Zugriff", VIEW: "nur sehen", REQUEST: "bearbeiten mit Genehmigung", EDIT: "bearbeiten" };
export const LEVEL_SHORT: Record<Level, string> = { NONE: "–", VIEW: "sehen", REQUEST: "mit Genehmigung", EDIT: "bearbeiten" };
export const rank = (l: Level) => LEVELS.indexOf(l);

export type Perms = Record<Area, Level>;

export const ROLE_KIND: Record<Role, string> = { ADMIN: "Systemadmin", PLANUNG: "Backoffice", TEAM: "Mitarbeiter (nur App)" };
export const ROLE_HELP: Record<Role, string> = {
  ADMIN: "Darf alles, auch Zugänge, Rechte und Genehmigungen.",
  PLANUNG: "Backoffice nach Rechte-Rolle. Ohne Rechte-Rolle: alles außer Zugänge.",
  TEAM: "Nur Team-App: eigene Jobs, Kalender, Chat, Checklisten. Sieht keine Stammdaten.",
};

const all = (l: Level) => Object.fromEntries(AREAS.map(([k]) => [k, l])) as Perms;

/** Wirksame Rechte eines Nutzers. */
export function effectivePerms(role: Role, rolePerms?: unknown): Perms {
  if (role === "ADMIN") return all("EDIT");
  if (role === "TEAM") return all("NONE");
  if (!rolePerms) return all("EDIT");
  const p = rolePerms as Partial<Record<string, string>>;
  return Object.fromEntries(AREAS.map(([k]) => [k, (LEVELS as readonly string[]).includes(p[k] ?? "") ? p[k] : "NONE"])) as Perms;
}

const DATEN: Record<string, Area> = {
  veranstalter: "kontakte",
  locations: "kontakte",
  lieferanten: "kontakte",
  qualifikationen: "personal",
  fuehrerscheine: "personal",
  positionen: "personal",
  artikelkategorien: "material",
  regeln: "buchungstool",
  "led-bespielung": "buchungstool",
  "plan-symbole": "plaene",
  checklisten: "plaene",
  kalendergruppen: "jobs",
  beistellungen: "plaene",
};
export const entityArea = (key: string): Area => DATEN[key] ?? "einstellungen";

/** Welcher Bereich gehört zu einer Backoffice-Adresse? "system" = nur Admin, null = immer erlaubt. */
export function areaForPath(path: string): Area | "system" | null {
  const p = path.split("?")[0].replace(/^\/backoffice/, "") || "/";
  const first = p.split("/")[1] ?? "";
  if (p === "/" || first === "anfragen" || first === "schnellanfrage") return "jobs";
  if (first === "daten") return entityArea(p.split("/")[2] ?? "");
  const map: Record<string, Area | "system"> = {
    angebote: "angebote",
    rechnungen: "angebote",
    eingangsrechnungen: "einkauf",
    kalkulation: "angebote",
    materialkosten: "angebote",
    plaene: "plaene",
    vorlagen: "plaene",
    inventar: "material",
    anlagen: "material",
    fahrzeuge: "material",
    veranstalter: "kontakte",
    dokumente: "jobs",
    karte: "jobs",
    dispo: "material",
    termine: "jobs",
    kalender: "jobs",
    aufgaben: "jobs",
    checklisten: "jobs",
    personal: "personal",
    teams: "personal",
    stammdaten: "buchungstool",
    fragen: "buchungstool",
    gestaltung: "buchungstool",
    werbetool: "werbung",
    auswertungen: "auswertungen",
    einstellungen: "einstellungen",
    nutzer: "system",
    sicherung: "system",
  };
  return map[first] ?? null;
}
