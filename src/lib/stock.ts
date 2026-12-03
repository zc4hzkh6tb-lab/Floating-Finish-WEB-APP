import "server-only";
import { prisma } from "./db";

export type Shortage = { articleId: string; name: string; number: string | null; need: number; have: number; date: string; others: number[] };
const day = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Bestand gegen Bedarf: Je VA-Tag wird die Menge jedes Artikels über alle Jobs (außer abgesagte) summiert.
 * Zugemietete Positionen zählen nicht gegen den eigenen Bestand. Defekte und Geräte in Reparatur werden abgezogen.
 */
export async function stockOverview() {
  const [rows, articles] = await Promise.all([
    prisma.jobPosition.findMany({
      where: { kind: "ARTICLE", rentIn: false, articleId: { not: null }, article: { isBundle: false }, booking: { status: { not: "ABGESAGT" } } },
      select: { articleId: true, quantity: true, bookingId: true, booking: { select: { number: true, days: { select: { date: true } } } } },
    }),
    prisma.article.findMany({ select: { id: true, name: true, number: true, quantity: true, units: { select: { status: true } } } }),
  ]);
  const stock = new Map(articles.map((a) => [a.id, { name: a.name, number: a.number, have: a.quantity - a.units.filter((u) => u.status === "DEFEKT" || u.status === "REPARATUR" || u.status === "AUSGEMUSTERT").length }]));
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
  return { have: Object.fromEntries([...stock].map(([id, s]) => [id, s.have])) as Record<string, number>, other };
}
