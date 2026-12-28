// Dokumenten-Baukasten: Aufbau und Aussehen aller Dokumente und PDFs.
// Ohne Datenbank, damit Dokumente, Editor und Live-Vorschau dieselben Regeln nutzen.
import { DEFAULT_ACCENT, FONTS, LOGO_SIZES, cleanField, has, hex, imageId, isObj, oneOf, str, type Field, type FontKey, type Value } from "./design";
import { cleanFolderConfig, type FolderConfig } from "./folder";

export type DocKey =
  | "mappe" | "angebot" | "anfrage" | "auftragsbestaetigung" | "rechnung" | "anzahlung" | "gutschrift" | "lieferschein" | "bericht" | "protokoll"
  | "zumietanfrage" | "packliste" | "materialliste" | "ablauf" | "planliste";

// ---------- Bausteine ----------

const YES_NO: [string, string][] = [["ja", "ja"], ["nein", "nein"]];
const title: Field = { key: "title", label: "Überschrift", type: "text" };
const text: Field = { key: "text", label: "Text", type: "long", help: "**Wort** wird fett gedruckt" };
const fallback: Field = { key: "fallback", label: "Wenn kein Bild gewählt ist", type: "select", def: "nichts", options: [["nichts", "nichts zeigen"], ["start", "Titelbild der Startseite nehmen"]] };

export const DOC_BLOCKS = {
  // feste Bausteine: gibt es je Dokument einmal
  kopf: {
    label: "Briefkopf", help: "Logo, Anschrift des Kunden und eure Anschrift", core: true,
    fields: [
      { key: "layout", label: "Logo", type: "select", def: "rechts", options: [["rechts", "rechts"], ["links", "links"], ["mitte", "mittig"]] },
      { key: "sender", label: "Kleine Absenderzeile ganz oben", type: "select", def: "ja", options: YES_NO },
      { key: "company", label: "Eure Anschrift zeigen", type: "select", def: "ja", options: YES_NO },
    ],
  },
  titel: { label: "Titelzeile", help: "Name des Dokuments, daneben Nummer und Datum", core: true, fields: [{ ...title, def: "{titel}" }, { key: "size", label: "Größe", type: "select", def: "normal", options: [["normal", "normal"], ["gross", "groß"], ["riesig", "sehr groß"]] }] },
  projekt: { label: "Projektkopf", help: "Kasten mit Projekt, Ort, Termin und Ansprechpartner", core: true, fields: [] },
  inhalt: { label: "Inhalt", help: "Positionen, Listen und Summen. Kommt automatisch aus dem Job", core: true, fields: [] },
  mappenkopf: { label: "Logo und Angebotsnummer", help: "Kopfzeile der ersten Seite", core: true, fields: [] },
  mappentitel: { label: "Titel der Mappe", help: "Große Überschrift der ersten Seite", core: true, fields: [{ key: "kicker", label: "Zeile über der Überschrift", type: "text", def: "{mappe}" }, { ...title, def: "{veranstaltung}" }, { ...text, def: "{veranstalter} · {ort}\n{termin}" }] },
  kurztext: { label: "Kurztext zum Paket", help: "Wird je Angebot automatisch gefüllt", core: true, fields: [] },
  preis: { label: "Gesamtpreis", help: "Bruttosumme des Angebots", core: true, fields: [{ ...title, label: "Beschriftung", def: "Gesamtpreis inkl. MwSt." }] },
  verzeichnis: { label: "Inhaltsverzeichnis", help: "Kleine Liste zum Anklicken", core: true, fields: [{ ...title, def: "Das steht in dieser Mappe" }] },
  portal: { label: "Hinweis auf das Kundenportal", help: "Mit Link zum Portal", core: true, fields: [{ ...text, def: "Diese Mappe, alle Termine und weitere Dokumente liegen in Ihrem Kundenportal. Dort können Sie auch Logos und Dateien für uns hochladen." }] },
  // freie Bausteine
  titelseite: {
    label: "Titelseite", help: "Eigene Seite mit Bild und großer Überschrift", core: false,
    fields: [
      { key: "layout", label: "Aufbau", type: "select", def: "oben", options: [["oben", "Bild oben, Text darunter"], ["voll", "Bild über die ganze Seite"]] },
      { key: "image", label: "Bild", type: "image" }, fallback,
      { key: "logo", label: "Logo zeigen", type: "select", def: "ja", options: YES_NO },
      { key: "kicker", label: "Zeile über der Überschrift", type: "text", def: "{titel}" }, { ...title, def: "{veranstaltung}" }, { ...text, def: "{veranstalter}\n{ort}\n{termin}" },
    ],
  },
  text: {
    label: "Text", help: "Überschrift und Text, zum Beispiel Bedingungen", core: false,
    fields: [title, text,
      { key: "look", label: "Aussehen", type: "select", def: "normal", options: [["normal", "normal"], ["rahmen", "mit Rahmen"], ["flaeche", "auf farbiger Fläche"], ["klein", "kleine Schrift"]] },
      { key: "align", label: "Ausrichtung", type: "select", def: "links", options: [["links", "links"], ["mitte", "mittig"], ["rechts", "rechts"]] }],
  },
  spalten: { label: "Zwei Spalten", help: "Zwei Texte nebeneinander", core: false, fields: [{ ...text, key: "left", label: "Linke Spalte" }, { ...text, key: "right", label: "Rechte Spalte" }] },
  bild: {
    label: "Bild", help: "Foto, Grafik oder Banner", core: false,
    fields: [
      { key: "image", label: "Bild", type: "image" }, fallback,
      { key: "width", label: "Breite", type: "select", def: "100", options: [["100", "ganze Breite"], ["75", "drei Viertel"], ["50", "halb"], ["25", "ein Viertel"]] },
      { key: "crop", label: "Höhe", type: "select", def: "ganz", options: [["ganz", "ganzes Bild"], ["streifen", "als Streifen zugeschnitten"]] },
      { key: "align", label: "Ausrichtung", type: "select", def: "links", options: [["links", "links"], ["mitte", "mittig"], ["rechts", "rechts"]] },
      { ...title, label: "Bildunterschrift" },
    ],
  },
  logos: {
    label: "Logos", help: "Mehrere Logos in einer Reihe, z. B. Serie, Verein, Sponsoren", core: false,
    fields: [title, { key: "size", label: "Größe", type: "select", def: "mittel", options: [["klein", "klein"], ["mittel", "mittel"], ["gross", "groß"]] }, { key: "items", label: "Logos", type: "list", itemLabel: "Logo", max: 12, fields: [{ key: "image", label: "Logo", type: "image" }] }],
  },
  unterschrift: { label: "Unterschriften", help: "Eine oder zwei Linien zum Unterschreiben", core: false, fields: [{ key: "left", label: "Links", type: "text", def: "Datum, Unterschrift" }, { key: "right", label: "Rechts", type: "text" }] },
  abstand: { label: "Abstand oder Linie", help: "Mehr Luft zwischen zwei Bausteinen", core: false, fields: [{ key: "size", label: "Höhe", type: "select", def: "mittel", options: [["klein", "klein"], ["mittel", "mittel"], ["gross", "groß"]] }, { key: "line", label: "Linie", type: "select", def: "nein", options: YES_NO }] },
  seite: { label: "Neue Seite", help: "Alles danach beginnt im PDF auf einer neuen Seite", core: false, fields: [] },
} satisfies Record<string, { label: string; help: string; core: boolean; fields: Field[] }>;
export type DocBlockType = keyof typeof DOC_BLOCKS;
export type DocBlock = { id: string; type: DocBlockType; hidden: boolean; data: Record<string, Value> };

const opt = (key: string, label: string): Field => ({ key, label, type: "select", def: "ja", options: YES_NO });
const NUMBERS = opt("numbers", "Nummern zeigen");
const DETAILS = opt("details", "Beschreibungen unter den Positionen zeigen");
const PRICES = opt("prices", "Einzelpreise zeigen (Summen bleiben immer stehen)");
const WEIGHT = opt("weight", "Gewicht und Volumen zeigen");

type DocDef = {
  label: string;
  group: "kunde" | "intern";
  help: string;
  /** Bausteine, die nicht ausgeblendet werden können */
  fixed: DocBlockType[];
  /** Felder im Baustein „Inhalt“ */
  options?: Field[];
  vars?: Record<string, string>;
  blocks: [DocBlockType, Record<string, string>?, "aus"?][];
};

const HELLO = "Sehr geehrte Damen und Herren,\n";
const BYE = "Mit freundlichen Grüßen\n{firma}";
const HEAD: DocDef["blocks"] = [["kopf"], ["titel"], ["projekt"]];
const INTERN: DocDef["blocks"] = [["kopf", {}, "aus"], ["titel", { size: "gross" }], ["projekt", {}, "aus"], ["inhalt"]];
const LAW: DocBlockType[] = ["kopf", "titel", "inhalt"];
const PAY = "Bitte überweisen Sie den Betrag bis zum {faellig} unter Angabe der Rechnungsnummer {nummer}.";
const PAY_VARS = { faellig: "zahlbar bis", summe: "Bruttosumme", notiz: "Notiz zum Dokument" };

/** Alle Dokumente. Die Vorgaben sehen aus wie vor dem Baukasten. */
export const DOCS: Record<DocKey, DocDef> = {
  mappe: {
    label: "Auftraggebermappe", group: "kunde", help: "Mappe mit Angebot, die der Kunde online bestätigt und als PDF bekommt", fixed: ["inhalt"], vars: { mappe: "Name der Mappe", summe: "Bruttosumme" },
    blocks: [["mappenkopf"], ["bild", { fallback: "start", crop: "streifen" }], ["mappentitel"], ["kurztext"], ["preis"], ["verzeichnis"], ["portal"], ["inhalt"]],
  },
  angebot: {
    label: "Angebot", group: "kunde", help: "Das einzelne Angebot ohne Mappe", fixed: ["titel", "inhalt"], options: [NUMBERS, DETAILS, PRICES], vars: { einleitung: "Einleitung aus dem Angebot", schluss: "Schlusstext aus dem Angebot", gueltig: "gültig bis", summe: "Bruttosumme" },
    blocks: [...HEAD, ["text", { text: `${HELLO}\n{einleitung}` }], ["inhalt"], ["text", { text: `{schluss}\n\n${BYE}` }]],
  },
  anfrage: {
    label: "Anfrage", group: "kunde", help: "Bestätigung, was angefragt wurde", fixed: ["titel", "inhalt"], options: [NUMBERS, DETAILS], vars: { notiz: "Notiz zum Dokument" },
    blocks: [...HEAD, ["text", { text: `${HELLO}vielen Dank für Ihre Anfrage. Wir haben folgende Leistungen für Sie aufgenommen und melden uns mit dem Angebot:` }], ["text", { text: "{notiz}" }], ["inhalt"], ["text", { text: BYE }]],
  },
  auftragsbestaetigung: {
    label: "Auftragsbestätigung", group: "kunde", help: "Nach der Zusage des Kunden", fixed: ["titel", "inhalt"], options: [NUMBERS, DETAILS, PRICES], vars: { notiz: "Notiz zum Dokument", summe: "Bruttosumme" },
    blocks: [...HEAD, ["text", { text: `${HELLO}vielen Dank für Ihren Auftrag. Wir bestätigen Ihnen folgende Leistungen:` }], ["text", { text: "{notiz}" }], ["inhalt"], ["text", { text: BYE }]],
  },
  rechnung: {
    label: "Rechnung und Schlussrechnung", group: "kunde", help: "Briefkopf, Titelzeile und Inhalt sind Pflichtangaben und bleiben immer sichtbar", fixed: LAW, vars: PAY_VARS,
    blocks: [...HEAD, ["text", { text: `${HELLO}{rechnungstext}` }], ["inhalt"], ["text", { text: PAY }], ["text", { text: "{notiz}" }], ["text", { text: BYE }]],
  },
  anzahlung: {
    label: "Anzahlungsrechnung", group: "kunde", help: "Briefkopf, Titelzeile und Inhalt sind Pflichtangaben und bleiben immer sichtbar", fixed: LAW, vars: { ...PAY_VARS, prozent: "Anzahlung in Prozent" },
    blocks: [...HEAD, ["text", { text: `${HELLO}wie vereinbart berechnen wir Ihnen eine Anzahlung von {prozent} % auf den Auftrag:` }], ["inhalt"], ["text", { text: PAY }], ["text", { text: "{notiz}" }], ["text", { text: BYE }]],
  },
  gutschrift: {
    label: "Gutschrift", group: "kunde", help: "Briefkopf, Titelzeile und Inhalt sind Pflichtangaben und bleiben immer sichtbar", fixed: LAW, vars: { rechnung: "Nummer der ursprünglichen Rechnung", summe: "Bruttosumme" },
    blocks: [...HEAD, ["text", { text: `${HELLO}zu unserer Rechnung {rechnung} schreiben wir Ihnen folgenden Betrag gut:` }], ["inhalt"], ["text", { text: BYE }]],
  },
  lieferschein: {
    label: "Lieferschein", group: "kunde", help: "Material, das wir liefern, mit Unterschriften", fixed: ["titel", "inhalt"], options: [NUMBERS, DETAILS, WEIGHT], vars: { notiz: "Notiz zum Dokument" },
    blocks: [...HEAD, ["text", { text: "Wir liefern Ihnen für die oben genannte Veranstaltung folgendes Material:" }], ["text", { text: "{notiz}" }], ["inhalt"], ["unterschrift", { left: "Übergeben (Datum, Unterschrift)", right: "Erhalten (Datum, Unterschrift)" }]],
  },
  bericht: {
    label: "Abschlussbericht", group: "kunde", help: "Zahlen und Höhepunkte nach dem Livestream", fixed: ["titel", "inhalt"],
    blocks: [...HEAD, ["text", { text: `${HELLO}vielen Dank für die Zusammenarbeit. Hier die wichtigsten Zahlen und Eindrücke vom Livestream:` }], ["inhalt"], ["text", { text: `Wir freuen uns auf das nächste Mal!\n${BYE}` }]],
  },
  protokoll: {
    label: "Technik-Protokoll", group: "kunde", help: "Prüfungen und Messwerte vor Ort", fixed: ["titel", "inhalt"],
    blocks: [...HEAD, ["text", { text: "Vor Ort wurden folgende Prüfungen durchgeführt und Messwerte festgehalten:" }], ["inhalt"], ["unterschrift", { left: "{firma} (Datum, Unterschrift)", right: "Veranstalter (Datum, Unterschrift)" }]],
  },
  zumietanfrage: {
    label: "Zumietanfrage", group: "intern", help: "Geht an einen Lieferanten", fixed: ["titel", "inhalt"], options: [NUMBERS, DETAILS], vars: { lieferant: "Ansprechpartner beim Lieferanten", notiz: "Notiz zum Dokument" },
    blocks: [...HEAD, ["text", { text: "Hallo {lieferant},\nfür die oben genannte Veranstaltung möchten wir folgendes Material anfragen. Bitte schicken Sie uns Verfügbarkeit und Preis." }], ["text", { text: "{notiz}" }], ["inhalt"]],
  },
  packliste: {
    label: "Packliste (gespeicherter Stand)", group: "intern", help: "Aus den Dokumenten im Job", fixed: ["titel", "inhalt"], options: [NUMBERS, WEIGHT], vars: { notiz: "Notiz zum Dokument" },
    blocks: [...HEAD, ["text", { text: "{notiz}" }], ["inhalt"]],
  },
  materialliste: { label: "Packliste (immer aktuell)", group: "intern", help: "Direkt aus den Positionen im Job", fixed: ["titel", "inhalt"], blocks: INTERN },
  ablauf: { label: "Sendeablauf", group: "intern", help: "Für die Regie", fixed: ["titel", "inhalt"], blocks: INTERN },
  planliste: { label: "Kabelliste und Abschnitts-Packliste", group: "intern", help: "Aus dem Aufbauplan", fixed: ["titel", "inhalt"], blocks: INTERN },
};
export const DOC_KEYS = Object.keys(DOCS) as DocKey[];

/** Platzhalter, die in jedem Dokument gehen. */
export const BASE_VARS: Record<string, string> = {
  titel: "Name des Dokuments", nummer: "Nummer", datum: "Datum", veranstaltung: "Veranstaltung", veranstalter: "Veranstalter", ansprechpartner: "Ansprechpartner", ort: "Ort", termin: "Termin", projekt: "Projektnummer",
  firma: "Firmenname", adresse: "eure Anschrift", kontakt: "euer Kontakt", bank: "Bankverbindung",
};
export const docVars = (k: DocKey) => ({ ...BASE_VARS, ...DOCS[k].vars });

export const blockFields = (k: DocKey, t: DocBlockType): Field[] => (t === "inhalt" ? (DOCS[k].options ?? []) : (DOC_BLOCKS[t].fields as Field[]));

export const newDocBlock = (k: DocKey, type: DocBlockType, id: string, data: Record<string, string> = {}): DocBlock => ({
  id, type, hidden: false,
  data: Object.fromEntries(blockFields(k, type).map((f) => [f.key, f.type === "list" ? [] : (data[f.key] ?? f.def ?? "")])),
});

// ---------- Gesamte Gestaltung ----------

/** Briefpapier. Maße in Millimetern. */
export type Paper = {
  id: string;
  name: string;
  image: string;
  /** früher eingetragene Bild-Adresse, nur solange kein eigenes Bild gewählt ist */
  url: string;
  follow: "gleich" | "ohne" | "bild";
  imageNext: string;
  top: number;
  bottom: number;
  side: number;
  /** Logo, Anschrift und Fußzeile stehen schon auf dem Papier */
  complete: boolean;
  /** Papier liegt vorgedruckt im Drucker: Bild nur am Bildschirm und im PDF, nicht beim Drucken */
  preprinted: boolean;
};
export const FOLLOW: Record<Paper["follow"], string> = { gleich: "dasselbe Papier", ohne: "leeres Papier", bild: "eigenes Bild" };
export const PAPER_LIMITS = { top: [5, 90], bottom: [5, 70], side: [5, 35] } as const;
export const newPaper = (id: string): Paper => ({ id, name: "Briefpapier", image: "", url: "", follow: "gleich", imageNext: "", top: 45, bottom: 30, side: 20, complete: true, preprinted: false });

export type DocConfig = {
  /** "standard", "keins" oder ID eines Briefpapiers */
  paper: string;
  /** "standard", "keins" oder Bild-ID */
  logo: string;
  blocks: DocBlock[];
};

export const TEXT_SIZES = { klein: "klein", normal: "normal", gross: "groß" } as const;
export const TABLES = { schlicht: "schlichte Linien", akzent: "Linien in der Akzentfarbe", flaeche: "farbige Kopfzeile", zebra: "jede zweite Zeile grau" } as const;
export const HEAD_COLORS = { schwarz: "schwarz", akzent: "Akzentfarbe" } as const;
export const FOOTERS = { zeile: "eine Zeile, mittig", spalten: "drei Spalten", keine: "keine Fußzeile" } as const;

export type DocDesign = {
  /** leer = wie in der Gestaltung der Kundenseiten */
  accent: string;
  logo: string;
  logoSize: keyof typeof LOGO_SIZES;
  font: FontKey;
  textSize: keyof typeof TEXT_SIZES;
  table: keyof typeof TABLES;
  headColor: keyof typeof HEAD_COLORS;
  papers: Paper[];
  /** Briefpapier für alle Dokumente, "" = keins */
  paper: string;
  footerStyle: keyof typeof FOOTERS;
  footerText: string;
  footerCols: [string, string, string];
  pageNumbers: boolean;
  mappe: FolderConfig;
  docs: Record<DocKey, DocConfig>;
};

const defaultBlocks = (k: DocKey, vars: Record<string, string> = {}): DocBlock[] =>
  DOCS[k].blocks.map(([type, data, off], i) => {
    const filled = Object.fromEntries(Object.entries(data ?? {}).map(([f, v]) => [f, v.replace("{rechnungstext}", vars.rechnungstext ?? "")]));
    return { ...newDocBlock(k, type, `${type}${i}`, filled), hidden: off === "aus" };
  });
export const MAPPE_BLOCKS = defaultBlocks("mappe");

/** Bisherige Einstellungen (Mappe, Briefpapier, Rechnungstext), aus denen die Startwerte entstehen. */
export type DocLegacy = { rechnungstext: string; briefpapier: string; mappe: unknown };

export function defaultDocDesign(old: DocLegacy): DocDesign {
  const m = isObj(old.mappe) ? old.mappe : {};
  const id = /^\/bilder\/([a-z0-9]{10,40})$/.exec(old.briefpapier)?.[1] ?? "";
  const url = id ? "" : paperUrl(old.briefpapier);
  const papers: Paper[] = id || url ? [{ ...newPaper("alt"), image: id, url, top: 10.5, bottom: 10.5, side: 10.5, complete: false }] : [];
  const docs = Object.fromEntries(DOC_KEYS.map((k) => [k, { paper: "standard", logo: (k === "mappe" ? m.showLogo : m.logoOnDocuments) === false ? "keins" : "standard", blocks: defaultBlocks(k, { rechnungstext: old.rechnungstext }) }])) as DocDesign["docs"];
  if (papers.length && m.letterhead !== true) docs.mappe.paper = "keins";
  const cover = docs.mappe.blocks.find((b) => b.type === "bild")!;
  if (m.cover === "") cover.hidden = true;
  else if (imageId(m.cover) && m.cover !== "gestaltung") cover.data = { ...cover.data, image: imageId(m.cover), fallback: "nichts" };
  return {
    accent: "", logo: "", logoSize: "mittel", font: "standard", textSize: "normal", table: "schlicht", headColor: "schwarz",
    papers, paper: papers[0]?.id ?? "",
    footerStyle: "zeile", footerText: "{firma} · {kontakt} · {bank}", footerCols: ["{firma}\n{adresse}", "{kontakt}", "{bank}"], pageNumbers: true,
    mappe: cleanFolderConfig(old.mappe), docs,
  };
}

// ---------- Eingaben säubern ----------

const paperUrl = (v: unknown) => (typeof v === "string" && v.length <= 1000 && (/^https?:\/\/[^\s"'()<>\\]+$/i.test(v) || /^\/(?![/\\])[^\s"'()<>\\]*$/.test(v)) ? v : "");
const slug = (v: unknown) => str(v, 40).replace(/[^\w-]/g, "");
const num = (v: unknown, [min, max]: readonly [number, number], def: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v * 2) / 2)) : def);

function cleanPapers(v: unknown, def: Paper[]): Paper[] {
  if (!Array.isArray(v)) return def;
  const seen = new Set(["", "standard", "keins"]);
  return v.filter(isObj).slice(0, 10).flatMap((p) => {
    const id = slug(p.id);
    if (seen.has(id)) return [];
    seen.add(id);
    const d = newPaper(id);
    return [{
      id, name: str(p.name, 60).trim() || d.name, image: imageId(p.image), url: paperUrl(p.url), follow: has(FOLLOW, p.follow) ? (p.follow as Paper["follow"]) : d.follow, imageNext: imageId(p.imageNext),
      top: num(p.top, PAPER_LIMITS.top, d.top), bottom: num(p.bottom, PAPER_LIMITS.bottom, d.bottom), side: num(p.side, PAPER_LIMITS.side, d.side), complete: p.complete === true, preprinted: p.preprinted === true,
    }];
  });
}

export function cleanDocBlocks(k: DocKey, v: unknown, def: DocBlock[]): DocBlock[] {
  if (!Array.isArray(v)) return def;
  const core = DOCS[k].blocks.map(([t]) => t).filter((t) => DOC_BLOCKS[t].core);
  const ids = new Set<string>();
  const types = new Set<string>();
  const list = v.filter(isObj).slice(0, 60).flatMap((b, i): DocBlock[] => {
    if (!has(DOC_BLOCKS, b.type)) return [];
    const type = b.type as DocBlockType;
    if (DOC_BLOCKS[type].core && (types.has(type) || !core.includes(type))) return [];
    types.add(type);
    const data = isObj(b.data) ? b.data : {};
    let id = slug(b.id) || `b${i}`;
    while (ids.has(id)) id += "x";
    ids.add(id);
    return [{ id, type, hidden: b.hidden === true && !DOCS[k].fixed.includes(type), data: Object.fromEntries(blockFields(k, type).map((f) => [f.key, data[f.key] === undefined && f.type !== "list" ? (f.def ?? "") : cleanField(f, data[f.key])])) }];
  });
  // Feste Bausteine können nicht verloren gehen, sonst fehlen z. B. Pflichtangaben auf der Rechnung
  for (const b of def) if (DOC_BLOCKS[b.type].core && !types.has(b.type)) list.push({ ...b, id: ids.has(b.id) ? `${b.id}-neu` : b.id, hidden: !DOCS[k].fixed.includes(b.type) });
  return list;
}

/** Macht aus gespeicherten oder gesendeten Daten immer eine vollständige, gültige Gestaltung. */
export function cleanDocDesign(raw: unknown, def: DocDesign): DocDesign {
  if (!isObj(raw)) return def;
  const docs = isObj(raw.docs) ? raw.docs : {};
  const papers = cleanPapers(raw.papers, def.papers);
  const known = papers.map((p) => p.id);
  const cols = Array.isArray(raw.footerCols) ? raw.footerCols : def.footerCols;
  return {
    accent: raw.accent === "" ? "" : hex(raw.accent, def.accent),
    logo: imageId(raw.logo),
    logoSize: has(LOGO_SIZES, raw.logoSize) ? (raw.logoSize as DocDesign["logoSize"]) : def.logoSize,
    font: has(FONTS, raw.font) ? (raw.font as FontKey) : def.font,
    textSize: has(TEXT_SIZES, raw.textSize) ? (raw.textSize as DocDesign["textSize"]) : def.textSize,
    table: has(TABLES, raw.table) ? (raw.table as DocDesign["table"]) : def.table,
    headColor: has(HEAD_COLORS, raw.headColor) ? (raw.headColor as DocDesign["headColor"]) : def.headColor,
    papers,
    paper: oneOf(raw.paper, known, ""),
    footerStyle: has(FOOTERS, raw.footerStyle) ? (raw.footerStyle as DocDesign["footerStyle"]) : def.footerStyle,
    footerText: str(raw.footerText, 500, def.footerText),
    footerCols: [0, 1, 2].map((i) => str(cols[i], 500)) as DocDesign["footerCols"],
    pageNumbers: raw.pageNumbers !== false,
    mappe: raw.mappe === undefined ? def.mappe : cleanFolderConfig(raw.mappe),
    docs: Object.fromEntries(DOC_KEYS.map((k) => {
      const c = docs[k];
      const d = def.docs[k];
      if (!isObj(c)) return [k, d];
      return [k, { paper: oneOf(c.paper, ["standard", "keins", ...known], "standard"), logo: c.logo === "keins" ? "keins" : imageId(c.logo) && c.logo !== "standard" ? imageId(c.logo) : "standard", blocks: cleanDocBlocks(k, c.blocks, d.blocks) }];
    })) as DocDesign["docs"],
  };
}

// ---------- Anzeige ----------

export type Company = { name: string; address: string; contact: string; bank: string };
/** Alles, was ein Dokument zum Aussehen braucht: Dokumenten-Gestaltung plus Angaben aus der Gestaltung der Kundenseiten. */
export type DocLook = { d: DocDesign; siteAccent: string; siteLogo: string; logoText: string; hero: string; company: Company };

export const lookAccent = (l: DocLook) => l.d.accent || l.siteAccent || DEFAULT_ACCENT;
export const lookPaper = (l: DocLook, k: DocKey): Paper | null => {
  const c = l.d.docs[k].paper;
  const id = c === "standard" ? l.d.paper : c;
  return l.d.papers.find((p) => p.id === id) ?? null;
};
/** Bild-ID des Logos, "" = Firmenname als Schriftzug, null = kein Logo */
export const lookLogo = (l: DocLook, k: DocKey): string | null => {
  const c = l.d.docs[k].logo;
  return c === "keins" ? null : c === "standard" ? l.d.logo || l.siteLogo : c;
};
/** Einstellung im Baustein „Inhalt“, z. B. ob Einzelpreise gezeigt werden. */
export const contentOptions = (l: DocLook, k: DocKey) => {
  const data = l.d.docs[k].blocks.find((b) => b.type === "inhalt")?.data ?? {};
  return { numbers: data.numbers !== "nein", details: data.details !== "nein", prices: data.prices !== "nein", weight: data.weight !== "nein" };
};
export type ContentOptions = ReturnType<typeof contentOptions>;

export const companyVars = (c: Company) => ({ firma: c.name, adresse: c.address, kontakt: c.contact, bank: c.bank });

/** Füllt Platzhalter. Ist ein Wert leer, verschwinden auch Leerzeichen und Trennpunkte daneben, und Zeilen, die dadurch leer werden. */
export function fillDoc(t: string, vars: Record<string, string | number | null | undefined>) {
  return t
    .split("\n")
    .flatMap((line) => {
      let gap = false;
      const out = line.replace(/\{(\w+)\}/g, (m, k: string) => {
        if (!Object.hasOwn(vars, k)) return m;
        const v = String(vars[k] ?? "");
        gap ||= !v;
        return v;
      });
      if (!gap) return [out];
      const clean = out.replace(/ +([,.;:!?])/g, "$1").replace(/^\s*·\s*/, "").replace(/(\s·)+\s*(?=\s·|$)/g, "").replace(/ {2,}/g, " ");
      return clean.trim() ? [clean] : [];
    })
    .join("\n")
    .trim();
}
