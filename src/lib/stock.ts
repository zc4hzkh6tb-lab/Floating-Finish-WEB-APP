import "server-only";
import { prisma } from "./db";
import { inFixedUnit, itemsByBundle, setContents, setKind } from "./sets";

export type Shortage = { articleId: string; name: string; number: string | null; need: number; have: number; date: string; others: number[]; site?: string };
const day = (d: Date) => d.toISOString().slice(0, 10);

/** Artikel mit eigenem Bestand: Einzelartikel und feste Einheiten. Lose Sets bestehen nur aus ihren Teilen, Platzhalter sind nur eine Geräteart. */
export const PHYSICAL = { placeholder: false, OR: [{ isBundle: false }, { bundleFixed: true }] };

export type StockLevel = {
  name: string;
  number: string | null;
  owned: number; // einsatzbereit insgesamt
  tied: number; // davon fest in Einheiten verbaut
  have: number; // einzeln buchbar
  toSpread: number; // auf Standorte verteilbar (Bestand ohne fest verbaute Teile, Defekte zählen mit)
};

const OUT = new Set(["DEFEKT", "REPARATUR", "AUSGEMUSTERT"]);

/** Bestand je Artikel: Defekte und Geräte in Reparatur sind abgezogen, ebenso Teile, die in festen Einheiten stecken. */
export async function stockLevels() {
  const [articles, bundleItems, sites, siteRows] = await Promise.all([
    prisma.article.findMany({ select: { id: true, name: true, number: true, quantity: true, active: true, isBundle: true, bundleFixed: true, placeholder: true, standsForId: true, units: { select: { status: true, siteId: true } } } }),
    prisma.bundleItem.findMany({ select: { bundleId: true, articleId: true, quantity: true } }),
    prisma.site.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.articleStock.findMany(),
  ]);
  const byId = new Map(articles.map((a) => [a.id, a]));
  const items = itemsByBundle(bundleItems);
  const tied = new Map<string, number>();
  for (const a of articles) {
    if (setKind(a) !== "fixed" || !a.active) continue;
    // Eine defekte Einheit bindet ihre Teile weiter, eine ausgemusterte nicht mehr
    const count = Math.max(0, a.quantity - a.units.filter((u) => u.status === "AUSGEMUSTERT").length);
    for (const [part, qty] of setContents(a.id, byId, items)) tied.set(part, (tied.get(part) ?? 0) + qty * count);
  }
  const stock = new Map<string, StockLevel>();
  for (const a of articles) {
    const owned = a.quantity - a.units.filter((u) => OUT.has(u.status)).length;
    const t = tied.get(a.id) ?? 0;
    stock.set(a.id, { name: a.name, number: a.number, owned, tied: t, have: t ? Math.max(0, owned - t) : owned, toSpread: Math.max(0, a.quantity - t) });
  }
  // Lose Sets: so oft, wie der Bestand der Teile reicht
  for (const a of articles) {
    if (setKind(a) !== "loose") continue;
    const parts = [...setContents(a.id, byId, items)];
    const possible = parts.length ? Math.max(0, Math.min(...parts.map(([id, qty]) => Math.floor((stock.get(id)?.have ?? 0) / qty)))) : 0;
    stock.set(a.id, { name: a.name, number: a.number, owned: possible, tied: 0, have: possible, toSpread: 0 });
  }
  // Platzhalter: alle Geräte, die dafür eingesetzt werden können
  const devices = new Map<string, string[]>();
  for (const a of articles) if (a.standsForId && a.active && !a.placeholder) devices.set(a.standsForId, [...(devices.get(a.standsForId) ?? []), a.id]);
  for (const a of articles) {
    if (!a.placeholder) continue;
    const n = (devices.get(a.id) ?? []).reduce((sum, id) => sum + (stock.get(id)?.have ?? 0), 0);
    stock.set(a.id, { name: a.name, number: a.number, owned: n, tied: 0, have: n, toSpread: 0 });
  }

  // Standorte: Artikel → Standort → Menge
  const spread = new Map<string, Map<string, number>>();
  for (const r of siteRows) if (r.quantity > 0) spread.set(r.articleId, (spread.get(r.articleId) ?? new Map<string, number>()).set(r.siteId, r.quantity));
  /** Ist der Artikel auf Standorte verteilt? Lose Sets und Platzhalter, sobald eines ihrer Teile bzw. Geräte verteilt ist. */
  const isSpread = (id: string): boolean => {
    const a = byId.get(id);
    if (!a) return false;
    if (a.placeholder) return (devices.get(id) ?? []).some(isSpread);
    return setKind(a) === "loose" ? [...setContents(id, byId, items).keys()].some((p) => spread.has(p)) : spread.has(id);
  };
  /** Buchbar an einem Standort. Nicht verteilte Artikel stehen überall mit dem ganzen Bestand zur Verfügung. */
  const siteHave = (id: string, siteId: string): number => {
    const a = byId.get(id);
    if (!a) return 0;
    if (a.placeholder) return (devices.get(id) ?? []).filter(isSpread).reduce((n, d) => n + siteHave(d, siteId), 0);
    if (setKind(a) === "loose") {
      const parts = [...setContents(id, byId, items)];
      return parts.length ? Math.max(0, Math.min(...parts.map(([p, qty]) => Math.floor(siteHave(p, siteId) / qty)))) : 0;
    }
    const total = stock.get(id)?.have ?? 0;
    const here = spread.get(id);
    if (!here) return total;
    return Math.max(0, Math.min(total, (here.get(siteId) ?? 0) - a.units.filter((u) => u.siteId === siteId && OUT.has(u.status)).length));
  };
  return { stock, articles: byId, items, sites, spread, isSpread, siteHave, devices };
}
export type StockLevels = Awaited<ReturnType<typeof stockLevels>>;

/** Positionen, die gegen den Bestand zählen: ohne Platzhalter, ohne lose Sets (dort zählen die Teile) und ohne Teile fester Einheiten (dort zählt die Einheit). */
export function countedPositions<T extends { id: string; parentId: string | null; bundleChild: boolean; articleId: string | null }>(rows: T[], articles: Map<string, { isBundle: boolean; bundleFixed: boolean; placeholder: boolean }>) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const kind = (id: string) => setKind(articles.get(id) ?? {});
  return rows.filter((r) => r.articleId && !articles.get(r.articleId)?.placeholder && kind(r.articleId) !== "loose" && !inFixedUnit(r, byId, (id) => kind(id) === "fixed"));
}

/**
 * Bestand gegen Bedarf: Je VA-Tag wird die Menge jedes Artikels über alle Jobs (außer abgesagte) summiert.
 * Zugemietete Positionen zählen nicht gegen den eigenen Bestand.
 * Verteilte Artikel: Jobs eines Teams mit Standort werden nur gegen den Bestand dort geprüft (site), alle übrigen gegen den Gesamtbestand.
 */
export async function stockOverview() {
  const [all, levels] = await Promise.all([
    prisma.jobPosition.findMany({
      where: { kind: "ARTICLE", articleId: { not: null }, booking: { status: { not: "ABGESAGT" } } },
      select: { id: true, parentId: true, bundleChild: true, rentIn: true, articleId: true, quantity: true, bookingId: true, booking: { select: { number: true, team: { select: { siteId: true } }, days: { select: { date: true } } } } },
    }),
    stockLevels(),
  ]);
  const { stock, articles } = levels;
  const rows = countedPositions(all, articles).filter((r) => !r.rentIn);
  // Datum → Artikel → Job → Menge
  const use = new Map<string, Map<string, Map<string, { qty: number; number: number; siteId: string | null }>>>();
  for (const r of rows) {
    for (const d of r.booking.days) {
      const k = day(d.date);
      const byArt = use.get(k) ?? new Map();
      const byJob = byArt.get(r.articleId!) ?? new Map();
      const cur = byJob.get(r.bookingId) ?? { qty: 0, number: r.booking.number, siteId: r.booking.team?.siteId ?? null };
      cur.qty += r.quantity;
      byJob.set(r.bookingId, cur);
      byArt.set(r.articleId!, byJob);
      use.set(k, byArt);
    }
  }
  const shortages = new Map<string, Shortage[]>();
  type Use = [bookingId: string, x: { qty: number; number: number; siteId: string | null }];
  const check = (articleId: string, date: string, jobs: Use[], have: number, affected = jobs, site?: string) => {
    const s = stock.get(articleId);
    const need = jobs.reduce((n, [, x]) => n + x.qty, 0);
    if (!s || need <= have) return;
    for (const [bookingId] of affected) {
      const list = shortages.get(bookingId) ?? [];
      const others = jobs.filter(([b]) => b !== bookingId).map(([, x]) => x.number);
      const ex = list.find((x) => x.articleId === articleId);
      if (!ex) list.push({ articleId, name: s.name, number: s.number, need, have, date, others, site });
      else if (need > ex.need) Object.assign(ex, { need, date, others });
      shortages.set(bookingId, list);
    }
  };
  for (const [date, byArt] of use) {
    for (const [articleId, byJob] of byArt) {
      const jobs = [...byJob];
      const total = stock.get(articleId)?.have ?? 0;
      if (!levels.isSpread(articleId)) {
        check(articleId, date, jobs, total);
        continue;
      }
      check(articleId, date, jobs, total, jobs.filter(([, x]) => !x.siteId));
      for (const site of levels.sites) {
        const mine = jobs.filter(([, x]) => x.siteId === site.id);
        check(articleId, date, mine, levels.siteHave(articleId, site.id), mine, site.name);
      }
    }
  }
  return { shortages, stock, use, levels };
}
/**
 * Für den Positionen-Editor: je Artikel der eigene Bestand und der höchste Bedarf anderer Jobs an den Tagen dieses Jobs.
 * Hat das Team einen Standort, zählt der Bestand dort und der Bedarf der Jobs vom selben Standort.
 */
export async function availabilityFor(bookingId: string) {
  const [{ stock, use, levels }, job] = await Promise.all([
    stockOverview(),
    prisma.bookingRequest.findUniqueOrThrow({ where: { id: bookingId }, select: { days: { select: { date: true } }, team: { select: { name: true, site: { select: { id: true, name: true } } } } } }),
  ]);
  const site = job.team?.site ?? null;
  const other: Record<string, number> = {};
  for (const d of job.days) {
    for (const [articleId, byJob] of use.get(day(d.date)) ?? []) {
      const local = !!site && levels.isSpread(articleId);
      const n = [...byJob].filter(([b, x]) => b !== bookingId && (!local || x.siteId === site.id)).reduce((s, [, x]) => s + x.qty, 0);
      other[articleId] = Math.max(other[articleId] ?? 0, n);
    }
  }
  const have = Object.fromEntries([...stock].map(([id, s]) => [id, site ? levels.siteHave(id, site.id) : s.have])) as Record<string, number>;
  // Materialpool des Teams: was am Standort liegt. Platzhalter und noch nicht verteilte Artikel bleiben wählbar.
  const pool = site ? [...stock.keys()].filter((id) => levels.articles.get(id)?.placeholder || !levels.isSpread(id) || have[id] > 0) : null;
  const unspread = site ? [...stock.keys()].filter((id) => !levels.articles.get(id)?.placeholder && !levels.isSpread(id)) : [];
  return { have, other, tied: Object.fromEntries([...stock].filter(([, s]) => s.tied > 0).map(([id, s]) => [id, s.tied])) as Record<string, number>, site, team: job.team?.name ?? null, pool, unspread, levels };
}
