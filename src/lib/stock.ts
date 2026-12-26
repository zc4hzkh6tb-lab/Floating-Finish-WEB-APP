import "server-only";
import { prisma } from "./db";
import { inFixedUnit, itemsByBundle, setContents, setKind } from "./sets";

export type Shortage = { articleId: string; name: string; number: string | null; need: number; have: number; date: string; others: number[] };
const day = (d: Date) => d.toISOString().slice(0, 10);

/** Artikel mit eigenem Bestand: Einzelartikel und feste Einheiten. Lose Sets bestehen nur aus ihren Teilen. */
export const PHYSICAL = { OR: [{ isBundle: false }, { bundleFixed: true }] };

export type StockLevel = {
  name: string;
  number: string | null;
  owned: number; // einsatzbereit insgesamt
  tied: number; // davon fest in Einheiten verbaut
  have: number; // einzeln buchbar
};

/** Bestand je Artikel: Defekte und Geräte in Reparatur sind abgezogen, ebenso Teile, die in festen Einheiten stecken. */
export async function stockLevels() {
  const [articles, bundleItems] = await Promise.all([
    prisma.article.findMany({ select: { id: true, name: true, number: true, quantity: true, active: true, isBundle: true, bundleFixed: true, units: { select: { status: true } } } }),
    prisma.bundleItem.findMany({ select: { bundleId: true, articleId: true, quantity: true } }),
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
    const owned = a.quantity - a.units.filter((u) => u.status === "DEFEKT" || u.status === "REPARATUR" || u.status === "AUSGEMUSTERT").length;
    const t = tied.get(a.id) ?? 0;
    stock.set(a.id, { name: a.name, number: a.number, owned, tied: t, have: t ? Math.max(0, owned - t) : owned });
  }
  // Lose Sets: so oft, wie der Bestand der Teile reicht
  for (const a of articles) {
    if (setKind(a) !== "loose") continue;
    const parts = [...setContents(a.id, byId, items)];
    const possible = parts.length ? Math.max(0, Math.min(...parts.map(([id, qty]) => Math.floor((stock.get(id)?.have ?? 0) / qty)))) : 0;
    stock.set(a.id, { name: a.name, number: a.number, owned: possible, tied: 0, have: possible });
  }
  return { stock, articles: byId, items };
}

/** Positionen, die gegen den Bestand zählen: ohne lose Sets (dort zählen die Teile) und ohne Teile fester Einheiten (dort zählt die Einheit). */
export function countedPositions<T extends { id: string; parentId: string | null; bundleChild: boolean; articleId: string | null }>(rows: T[], articles: Map<string, { isBundle: boolean; bundleFixed: boolean }>) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const kind = (id: string) => setKind(articles.get(id) ?? {});
  return rows.filter((r) => r.articleId && kind(r.articleId) !== "loose" && !inFixedUnit(r, byId, (id) => kind(id) === "fixed"));
}

/**
 * Bestand gegen Bedarf: Je VA-Tag wird die Menge jedes Artikels über alle Jobs (außer abgesagte) summiert.
 * Zugemietete Positionen zählen nicht gegen den eigenen Bestand.
 */
export async function stockOverview() {
  const [all, { stock, articles }] = await Promise.all([
    prisma.jobPosition.findMany({
      where: { kind: "ARTICLE", articleId: { not: null }, booking: { status: { not: "ABGESAGT" } } },
      select: { id: true, parentId: true, bundleChild: true, rentIn: true, articleId: true, quantity: true, bookingId: true, booking: { select: { number: true, days: { select: { date: true } } } } },
    }),
    stockLevels(),
  ]);
  const rows = countedPositions(all, articles).filter((r) => !r.rentIn);
  // Datum → Artikel → Job → Menge
  const use = new Map<string, Map<string, Map<string, { qty: number; number: number }>>>();
  for (const r of rows) {
    for (const d of r.booking.days) {
      const k = day(d.date);
      const byArt = use.get(k) ?? new Map();
      const byJob = byArt.get(r.articleId!) ?? new Map();
      const cur = byJob.get(r.bookingId) ?? { qty: 0, number: r.booking.number };
      cur.qty += r.quantity;
      byJob.set(r.bookingId, cur);
      byArt.set(r.articleId!, byJob);
      use.set(k, byArt);
    }
  }
  const shortages = new Map<string, Shortage[]>();
  for (const [date, byArt] of use) {
    for (const [articleId, byJob] of byArt) {
      const s = stock.get(articleId);
      if (!s) continue;
      const need = [...byJob.values()].reduce((n, x) => n + x.qty, 0);
      if (need <= s.have) continue;
      for (const [bookingId] of byJob) {
        const list = shortages.get(bookingId) ?? [];
        const ex = list.find((x) => x.articleId === articleId);
        const others = [...byJob].filter(([b]) => b !== bookingId).map(([, x]) => x.number);
        if (!ex) list.push({ articleId, name: s.name, number: s.number, need, have: s.have, date, others });
        else if (need > ex.need) Object.assign(ex, { need, date, others });
        shortages.set(bookingId, list);
      }
    }
  }
  return { shortages, stock, use };
}

/** Für den Positionen-Editor: je Artikel der eigene Bestand und der höchste Bedarf anderer Jobs an den Tagen dieses Jobs. */
export async function availabilityFor(bookingId: string) {
  const [{ stock, use }, days] = await Promise.all([stockOverview(), prisma.bookingDay.findMany({ where: { bookingId }, select: { date: true } })]);
  const other: Record<string, number> = {};
  for (const d of days) {
    for (const [articleId, byJob] of use.get(day(d.date)) ?? []) {
      const n = [...byJob].filter(([b]) => b !== bookingId).reduce((s, [, x]) => s + x.qty, 0);
      other[articleId] = Math.max(other[articleId] ?? 0, n);
    }
  }
  return { have: Object.fromEntries([...stock].map(([id, s]) => [id, s.have])) as Record<string, number>, other, tied: Object.fromEntries([...stock].filter(([, s]) => s.tied > 0).map(([id, s]) => [id, s.tied])) as Record<string, number> };
}
