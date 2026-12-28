// Artikeltabelle und CSV: gemeinsame Spalten, Prüfung der Eingaben und CSV-Lesen (geteilt von Server und Client).
import { ARTICLE_KIND } from "./labels";
import { TRACKING } from "./tracking";

export type ColKey =
  | "manufacturer" | "name" | "internalName" | "number" | "category" | "kind" | "quantity" | "tracking"
  | "weightKg" | "lengthCm" | "widthCm" | "heightCm" | "powerW" | "voltage" | "yearly" | "nextDue"
  | "model" | "unit" | "storage" | "purchasePrice" | "rentalPrice" | "salePrice" | "notes";
type ColType = "text" | "num" | "int" | "category" | "kind" | "tracking" | "yes" | "date";
export type Col = { key: ColKey; label: string; type: ColType; width: number; unit?: string; more?: boolean; aliases?: string[]; hint?: string };

export const COLS: Col[] = [
  { key: "manufacturer", label: "Hersteller", type: "text", width: 130, aliases: ["marke", "manufacturer"] },
  { key: "name", label: "Artikelname", type: "text", width: 220, aliases: ["name", "artikel", "bezeichnung"] },
  { key: "internalName", label: "Interne Bezeichnung", type: "text", width: 160, aliases: ["intern", "internername"] },
  { key: "number", label: "Artikelnr.", type: "text", width: 80, aliases: ["artikelnummer", "nr", "nummer", "artnr"], hint: "Leer = nächste freie Nummer der Kategorie" },
  { key: "category", label: "Kategorie", type: "category", width: 190, aliases: ["artikelkategorie"] },
  { key: "kind", label: "Art", type: "kind", width: 100, aliases: ["artikelart"] },
  { key: "quantity", label: "Bestand", type: "int", width: 70, aliases: ["menge", "anzahl", "stueck"] },
  { key: "tracking", label: "Führung", type: "tracking", width: 80, aliases: ["bestandsfuehrung"], hint: "Einzeln = jedes Gerät mit eigener Seriennummer. Menge = nur Stückzahl, z. B. Kabel. Leer = Geräte einzeln, alles andere als Menge" },
  { key: "weightKg", label: "Gewicht (kg)", type: "num", unit: "kg", width: 80 },
  { key: "lengthCm", label: "Länge (cm)", type: "num", unit: "cm", width: 75 },
  { key: "widthCm", label: "Breite (cm)", type: "num", unit: "cm", width: 75 },
  { key: "heightCm", label: "Höhe (cm)", type: "num", unit: "cm", width: 75 },
  { key: "powerW", label: "Strom (W)", type: "num", unit: "W", width: 75, aliases: ["stromaufnahme", "leistung", "leistungsaufnahme"] },
  { key: "voltage", label: "Spannung", type: "text", width: 110, aliases: ["anschluss", "spannunganschluss"] },
  { key: "yearly", label: "Jährl. Prüfung", type: "yes", width: 70, aliases: ["jaehrlichepruefung", "jaehrlichepruefungen", "pruefungjaehrlich"], hint: "Legt eine jährliche Prüfung mit Erinnerung an" },
  { key: "nextDue", label: "Nächste Prüfung", type: "date", width: 130, aliases: ["naechsterpruefungstermin"] },
  { key: "model", label: "Modell", type: "text", width: 120, more: true },
  { key: "unit", label: "Einheit", type: "text", width: 70, more: true },
  { key: "storage", label: "Lagerplatz", type: "text", width: 120, more: true, aliases: ["lagerort", "regal"] },
  { key: "purchasePrice", label: "Einkaufspreis (€)", type: "num", unit: "€", width: 95, more: true, aliases: ["einkauf", "ek"] },
  { key: "rentalPrice", label: "Mietpreis/Tag (€)", type: "num", unit: "€", width: 95, more: true, aliases: ["mietpreis", "miete"] },
  { key: "salePrice", label: "Verkaufspreis (€)", type: "num", unit: "€", width: 95, more: true, aliases: ["verkauf", "vk"] },
  { key: "notes", label: "Notizen", type: "text", width: 200, more: true, aliases: ["notiz", "bemerkung"] },
];
export const COL = Object.fromEntries(COLS.map((c) => [c.key, c])) as Record<ColKey, Col>;

export type Cells = Partial<Record<ColKey, string>>;
export type ArticleRow = { id: string; set: "none" | "loose" | "fixed"; cells: Record<ColKey, string> };
export type CatRef = { id: string; name: string; path: string };
export type RowInput = { key: string; id: string | null; cells: Cells };
export type RowError = { key: string; col?: ColKey; msg: string };

export const numText = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));
export const dateText = (iso: string) => iso.replace(/^(\d{4})-(\d\d)-(\d\d)$/, "$3.$2.$1");

const plain = (s: string) => s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]/g, "");
const catKey = (s: string) => s.split(/[›>/]/).map(plain).join(">");

export type Parsed = { value: string | number | boolean | null } | { error: string };

/** Eine Zelle prüfen und in den gespeicherten Wert umwandeln. Leere Zelle = null. */
export function parseCell(key: ColKey, raw: string, cats: CatRef[]): Parsed {
  const col = COL[key];
  const s = raw.trim();
  if (col.type === "yes") {
    if (["", "nein", "n", "0", "false", "-", "–"].includes(s.toLowerCase())) return { value: false };
    if (["ja", "j", "x", "1", "true", "yes", "✓"].includes(s.toLowerCase())) return { value: true };
    return { error: "Bitte ja oder nein" };
  }
  if (!s) return key === "name" ? { error: "Artikelname fehlt" } : { value: null };
  if (col.type === "text") return { value: s };
  if (col.type === "num" || col.type === "int") {
    const m = s.match(/^([\d.,\s]+)\s*(.*)$/);
    const unit = m?.[2].trim().toLowerCase();
    if (!m || (unit && unit !== col.unit?.toLowerCase() && !(col.type === "int" && /^(stk|stück|x)\.?$/.test(unit)))) return { error: `Bitte eine Zahl${col.unit ? ` in ${col.unit}` : ""}` };
    let t = m[1].replace(/\s/g, "");
    // Ohne Komma ist „1.500“ nicht eindeutig: 1500 oder 1,5?
    if (!t.includes(",") && /^[1-9]\d{0,2}\.\d{3}$/.test(t)) return { error: `„${t}“ ist nicht eindeutig, bitte ${t.replace(".", "")} oder ${t.replace(".", ",").replace(/,?0+$/, "")} schreiben` };
    if (t.includes(",")) {
      if (!/^(\d+|\d{1,3}(\.\d{3})+),\d*$/.test(t)) return { error: "Zahl nicht lesbar" };
      t = t.replace(/\./g, "").replace(",", ".");
    } else if (/^\d{1,3}(\.\d{3}){2,}$/.test(t)) t = t.replace(/\./g, "");
    else if (!/^\d+(\.\d*)?$/.test(t)) return { error: "Zahl nicht lesbar" };
    const n = Number(t);
    if (!Number.isFinite(n) || n > 2_000_000_000) return { error: "Zahl nicht lesbar" };
    if (col.type === "int" && !Number.isInteger(n)) return { error: "Bitte eine ganze Zahl" };
    return { value: n };
  }
  if (col.type === "date") {
    const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    const g = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})$/);
    const [y, mo, d] = m ? [+m[1], +m[2], +m[3]] : g ? [+g[3] + (g[3].length === 2 ? 2000 : 0), +g[2], +g[1]] : [0, 0, 0];
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (y < 2000 || y > 2100 || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return { error: "Datum bitte als TT.MM.JJJJ" };
    return { value: dt.toISOString().slice(0, 10) };
  }
  if (col.type === "kind") {
    const hit = Object.entries(ARTICLE_KIND).find(([k, l]) => plain(k) === plain(s) || plain(l) === plain(s));
    return hit ? { value: hit[0] } : { error: `Art bitte: ${Object.values(ARTICLE_KIND).join(", ")}` };
  }
  if (col.type === "tracking") {
    const hit = Object.entries(TRACKING).find(([k, l]) => plain(k) === plain(s) || plain(l) === plain(s));
    return hit ? { value: hit[0] } : { error: `Führung bitte: ${Object.values(TRACKING).join(" oder ")}` };
  }
  const k = catKey(s);
  const hits = cats.filter((c) => catKey(c.path) === k);
  const byName = hits.length ? hits : cats.filter((c) => plain(c.name) === plain(s));
  if (byName.length === 1) return { value: byName[0].id };
  return { error: byName.length ? "Kategorie mehrfach vorhanden, bitte mit Oberkategorie angeben" : `Kategorie „${s}“ gibt es noch nicht` };
}

/** Anzeigetext zu einer geprüften Zelle, damit z. B. „12.3.2027“ im Datumsfeld und „gerät“ einheitlich erscheint. */
export function normalizeCell(key: ColKey, raw: string, cats: CatRef[]): string {
  const p = parseCell(key, raw, cats);
  if ("error" in p) return raw.trim();
  if (p.value === null) return "";
  if (typeof p.value === "boolean") return p.value ? "ja" : "";
  if (typeof p.value === "number") return numText(p.value);
  if (key === "category") return cats.find((c) => c.id === p.value)!.path;
  if (key === "kind") return ARTICLE_KIND[p.value as keyof typeof ARTICLE_KIND];
  if (key === "tracking") return TRACKING[p.value as keyof typeof TRACKING];
  return p.value;
}

/** CSV oder aus Excel kopierte Zellen lesen. Trennzeichen wird an der ersten Zeile erkannt, Anführungszeichen sind erlaubt. */
export function parseCsv(input: string, delimiter?: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  let sep = delimiter;
  if (!sep) {
    const first = text.replace(/"[^"]*"/g, "").split(/\r?\n/, 1)[0];
    sep = [";", "\t", ","].reduce((best, c) => (first.split(c).length > first.split(best).length ? c : best), ";");
  }
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** Kopfzeile zuordnen. Fremde Einheiten (z. B. „Gewicht (g)“) werden abgelehnt statt falsch übernommen. */
export function matchHeader(header: string): { key: ColKey | "id" } | { problem: string } | null {
  const h = header.trim();
  if (!h) return null;
  if (plain(h) === "id") return { key: "id" };
  const unit = h.match(/[([]([^)\]]*)[)\]]\s*$/)?.[1].trim();
  const base = plain(h.replace(/[([][^)\]]*[)\]]\s*$/, ""));
  const col = COLS.find((c) => plain(c.label.replace(/\s*\(.*$/, "")) === base || plain(c.key) === base || c.aliases?.includes(base));
  if (!col) return { problem: `Spalte „${h}“ kenne ich nicht, sie wird übersprungen.` };
  if (unit && col.unit && unit.toLowerCase() !== col.unit.toLowerCase()) return { problem: `Spalte „${h}“ wird übersprungen, erwartet wird ${col.unit}.` };
  return { key: col.key };
}

export type ImportResult = { edits: Map<string, Cells>; added: Cells[]; changed: number; same: number; warnings: string[] };

/**
 * CSV gegen die vorhandenen Artikel abgleichen: zuerst über die ID, dann die Artikelnummer, ohne beides über Hersteller und Name.
 * Leere Zellen ändern nichts. Es wird nichts gespeichert, das Ergebnis landet als offene Änderung in der Tabelle.
 */
export function importCsv(text: string, rows: ArticleRow[], cats: CatRef[]): ImportResult {
  const res: ImportResult = { edits: new Map(), added: [], changed: 0, same: 0, warnings: [] };
  const table = parseCsv(text).map((r) => r.map((c) => c.trim()));
  const at = table.findIndex((r) => r.some(Boolean));
  if (at < 0) return { ...res, warnings: ["Die Datei ist leer."] };
  const seenCols = new Set<string>();
  const heads = table[at].map((h) => {
    const m = matchHeader(h);
    if (!m) return null;
    if ("problem" in m) { res.warnings.push(m.problem); return null; }
    if (seenCols.has(m.key)) { res.warnings.push(`Spalte „${h}“ kommt doppelt vor, nur die erste zählt.`); return null; }
    seenCols.add(m.key);
    return m.key;
  });
  if (!seenCols.has("name") && !seenCols.has("id") && !seenCols.has("number")) return { ...res, warnings: ["In der ersten Zeile fehlt die Spalte „Artikelname“. Am einfachsten die leere Vorlage verwenden."] };
  const same = (a: string | undefined, b: string | undefined) => (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();
  const used = new Set<string>();
  const seenNew: Cells[] = [];
  table.slice(at + 1).forEach((line, n) => {
    if (!line.some(Boolean)) return;
    const no = at + n + 2;
    let id = "";
    const cells: Cells = {};
    heads.forEach((k, i) => {
      const v = line[i] ?? "";
      if (!k || !v) return;
      if (k === "id") id = v;
      else cells[k] = normalizeCell(k, v, cats);
    });
    let hit = id ? rows.find((r) => r.id === id) : undefined;
    if (!hit) {
      const found = cells.number ? rows.filter((r) => same(r.cells.number, cells.number)) : cells.name ? rows.filter((r) => same(r.cells.name, cells.name) && same(r.cells.manufacturer, cells.manufacturer) && (!cells.internalName || !r.cells.internalName || same(r.cells.internalName, cells.internalName))) : [];
      if (found.length > 1) { res.warnings.push(`Zeile ${no}: „${cells.number ?? cells.name}“ passt auf ${found.length} Artikel, übersprungen. Bitte ID oder eindeutige Artikelnummer angeben.`); return; }
      hit = found[0];
    }
    if (hit) {
      if (used.has(hit.id)) { res.warnings.push(`Zeile ${no}: „${hit.cells.name}“ kommt in der Datei doppelt vor, übersprungen.`); return; }
      used.add(hit.id);
      const diff: Cells = {};
      for (const [k, v] of Object.entries(cells) as [ColKey, string][]) {
        if ((k === "quantity" || k === "tracking") && hit.set === "loose") continue; // Bestand kommt aus den Teilen
        if (v !== hit.cells[k]) diff[k] = v;
      }
      if (Object.keys(diff).length) { res.edits.set(hit.id, diff); res.changed++; } else res.same++;
      return;
    }
    if (seenNew.some((x) => (cells.number ? same(x.number, cells.number) : same(x.name, cells.name) && same(x.manufacturer, cells.manufacturer) && same(x.internalName, cells.internalName)))) { res.warnings.push(`Zeile ${no}: „${cells.name ?? cells.number}“ kommt in der Datei doppelt vor, übersprungen. Mehrere Stück bitte über „Bestand“ angeben.`); return; }
    seenNew.push(cells);
    res.added.push(cells);
  });
  return res;
}
