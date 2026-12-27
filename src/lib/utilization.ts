import "server-only";
import { prisma } from "./db";
import { posTotal } from "./positions";
import { countedPositions, PHYSICAL, type StockLevels } from "./stock";

type Job = { id: string; days: { date: Date }[]; team?: { siteId: string | null } | null };
export const dayKeys = (jobs: Job[]) => new Set(jobs.flatMap((b) => b.days.map((d) => d.date.toISOString().slice(0, 10))));

export type ArticleUse = { id: string; name: string; have: number; pieceDays: number; capacity: number; revenue: number };

/**
 * Materialauslastung: eingesetzte Stück × VA-Tage gegen Bestand × Veranstaltungstage.
 * eventDays sind alle Tage mit mindestens einem beauftragten Job der Firma, damit Standorte vergleichbar bleiben.
 * Mit Standort zählt nur, was dort liegt und von dort entnommen wurde, auch für Jobs anderer Teams. Zumiete zählt nicht. Umsatz: einzeln berechnete Positionen, ohne Paketanteil.
 */
export async function articleUse(jobs: Job[], levels: StockLevels, eventDays: number, siteId: string | null): Promise<ArticleUse[]> {
  const byId = new Map(jobs.map((b) => [b.id, b]));
  const [articles, positions] = await Promise.all([
    prisma.article.findMany({ where: { active: true, kind: { not: "VERBRAUCH" }, ...PHYSICAL }, select: { id: true, name: true } }),
    prisma.jobPosition.findMany({ where: { kind: "ARTICLE", articleId: { not: null }, bookingId: { in: [...byId.keys()] } } }),
  ]);
  const days = new Map<string, number>();
  const revenue = new Map<string, number>();
  for (const p of countedPositions(positions, levels.articles)) {
    // Mitgebrachtes Material gehört zu keinem Lagerort
    if (p.rentIn || (siteId && p.staffRequestId)) continue;
    if (siteId && (p.fromSiteId ?? byId.get(p.bookingId)!.team?.siteId) !== siteId) continue;
    days.set(p.articleId!, (days.get(p.articleId!) ?? 0) + p.quantity * byId.get(p.bookingId)!.days.length);
    revenue.set(p.articleId!, (revenue.get(p.articleId!) ?? 0) + posTotal(p));
  }
  return articles
    .filter((a) => !siteId || (levels.isSpread(a.id) && levels.siteHave(a.id, siteId) > 0))
    .map((a) => {
      const have = siteId ? levels.siteHave(a.id, siteId) : (levels.stock.get(a.id)?.have ?? 0) + [...(levels.held.get(a.id)?.keys() ?? [])].reduce((n, u) => n + levels.personHave(a.id, u), 0);
      return { id: a.id, name: a.name, have, pieceDays: days.get(a.id) ?? 0, capacity: have * eventDays, revenue: revenue.get(a.id) ?? 0 };
    });
}

export const utilization = (rows: ArticleUse[]) => {
  const cap = rows.reduce((n, r) => n + r.capacity, 0);
  return cap ? rows.reduce((n, r) => n + r.pieceDays, 0) / cap : null;
};
