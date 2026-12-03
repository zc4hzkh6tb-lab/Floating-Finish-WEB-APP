// Gemeinsame Typen und Rechenhilfen für Aufbaupläne (Editor im Browser und Listen auf dem Server).

export type PlanDevice = { articleId?: string; number?: string | null; name: string; qty: number };
export type PlanItem = {
  id: string; symbolId: string; name: string; icon?: string; shape?: string; prefix?: string | null; color: string;
  x: number; y: number; rot: number; label: string; group?: string;
  section?: string; devices?: PlanDevice[];
};
export type PlanLine = {
  id: string; symbolId: string; name: string; color: string; style?: string; points: [number, number][]; label: string;
  section?: string;
  from?: string; to?: string; fromSlot?: string; toSlot?: string;
  articleId?: string; lengthM?: number; // feste Länge statt aus dem Plan gemessen
};
export type PlanZone = { id: string; x: number; y: number; w: number; h: number; label: string; fill: string; stroke: string; hatch?: boolean; group?: string };
export type PlanSection = { id: string; name: string; color: string };
export type PlanData = {
  bg?: string; items: PlanItem[]; lines: PlanLine[]; zones?: PlanZone[]; sections?: PlanSection[];
  scale?: number; showLegend?: boolean; legend?: "off" | "plan" | "below"; hidden?: string[];
};
export type PlanArticle = { id: string; number: string | null; name: string; path: string };

export const SECTION_COLORS = ["#2563eb", "#16a34a", "#dc2626", "#9333ea", "#ea580c", "#0891b2", "#ca8a04", "#db2777"];

export const lineLen = (pts: [number, number][]) => pts.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);

/** Gemessene Länge in Metern (aufgerundet), oder fest eingetragene Länge. */
export function cableMeters(l: PlanLine, scale?: number): number | null {
  if (l.lengthM) return l.lengthM;
  if (!scale) return null;
  return Math.ceil(lineLen(l.points) / scale);
}

/** Länge aus dem Artikelnamen lesen, z. B. „SDI-Kabel 25 m“ → 25. */
export const articleMeters = (name: string) => {
  const m = name.match(/(\d+(?:[.,]\d+)?)\s*m\b/);
  return m ? Number(m[1].replace(",", ".")) : null;
};

const KEYS: [RegExp, RegExp][] = [
  [/sdi/i, /sdi/i],
  [/hdmi/i, /hdmi/i],
  [/glasfaser|lwl|fiber/i, /glasfaser/i],
  [/netzwerk|cat|lan/i, /netzwerk/i],
  [/xlr|audio/i, /xlr/i],
  [/cee\s*32|32\s*a/i, /cee\s*32/i],
  [/cee\s*16|16\s*a/i, /cee\s*16/i],
  [/schuko|230/i, /schuko|strom/i],
];

/** Passendes Kabel aus dem Inventar vorschlagen: gleiche Art, kürzestes Kabel, das lang genug ist (±1 m Toleranz). */
export function suggestCable(lineName: string, meters: number | null, articles: PlanArticle[]): PlanArticle | null {
  const key = KEYS.find(([k]) => k.test(lineName));
  if (!key) return null;
  const pool = articles
    .filter((a) => key[1].test(`${a.path} ${a.name}`) && articleMeters(a.name) != null)
    .sort((a, b) => articleMeters(a.name)! - articleMeters(b.name)!);
  if (!pool.length) return null;
  if (meters == null) return null;
  return pool.find((a) => articleMeters(a.name)! >= meters - 1) ?? pool[pool.length - 1];
}

export type CableRow = {
  line: PlanLine; label: string; type: string; from: string; to: string; meters: number | null;
  article: PlanArticle | null; suggested: boolean; section: PlanSection | null;
};

export function cableList(d: PlanData, articles: PlanArticle[]): CableRow[] {
  const items = new Map(d.items.map((i) => [i.id, i]));
  const secs = new Map((d.sections ?? []).map((s) => [s.id, s]));
  const end = (id?: string, slot?: string) => {
    const it = id ? items.get(id) : undefined;
    const name = it ? (it.label ? `${it.label} ${it.name}` : it.name) : "";
    return [name, slot].filter(Boolean).join(" · ") || "–";
  };
  return d.lines
    .filter((l) => l.symbolId && !/bahn|absperr/i.test(l.name))
    .map((l, n) => {
      const meters = cableMeters(l, d.scale);
      const chosen = l.articleId ? articles.find((a) => a.id === l.articleId) ?? null : null;
      const article = chosen ?? suggestCable(l.name, meters, articles);
      return { line: l, label: l.label || `C${n + 1}`, type: l.name, from: end(l.from, l.fromSlot), to: end(l.to, l.toSlot), meters, article, suggested: !chosen && !!article, section: (l.section && secs.get(l.section)) || null };
    });
}

export type PackRow = { key: string; number: string | null; name: string; qty: number; articleId?: string; source: string[] };

/** Material je Abschnitt: Geräte an den Symbolen plus Kabel. Schlüssel "" = ohne Abschnitt. */
export function sectionPacking(d: PlanData, articles: PlanArticle[]): Map<string, PackRow[]> {
  const out = new Map<string, Map<string, PackRow>>();
  const add = (sec: string, r: Omit<PackRow, "source">, src: string) => {
    const m = out.get(sec) ?? new Map<string, PackRow>();
    const k = r.articleId ?? r.name;
    const cur = m.get(k);
    if (cur) { cur.qty += r.qty; if (src && !cur.source.includes(src)) cur.source.push(src); }
    else m.set(k, { ...r, key: k, source: src ? [src] : [] });
    out.set(sec, m);
  };
  for (const i of d.items) for (const dev of i.devices ?? []) add(i.section ?? "", { key: "", number: dev.number ?? null, name: dev.name, qty: dev.qty, articleId: dev.articleId }, i.label || i.name);
  for (const c of cableList(d, articles)) {
    if (c.article) add(c.line.section ?? "", { key: "", number: c.article.number, name: c.article.name, qty: 1, articleId: c.article.id }, c.label);
    else add(c.line.section ?? "", { key: "", number: null, name: `${c.type}${c.meters ? ` ${c.meters} m` : ""}`, qty: 1 }, c.label);
  }
  return new Map([...out].map(([k, m]) => [k, [...m.values()].sort((a, b) => (a.number ?? "~").localeCompare(b.number ?? "~", "de", { numeric: true }))]));
}
