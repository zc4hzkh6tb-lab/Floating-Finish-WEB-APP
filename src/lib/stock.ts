import "server-only";
import { prisma } from "./db";
import { inFixedUnit, itemsByBundle, setContents, setKind } from "./sets";

export type Shortage = { articleId: string; name: string; number: string | null; need: number; have: number; date: string; others: number[]; site?: string; person?: string };
const day = (d: Date) => d.toISOString().slice(0, 10);

/** Artikel mit eigenem Bestand: Einzelartikel und feste Einheiten. Lose Sets bestehen nur aus ihren Teilen, Platzhalter sind nur eine Geräteart. */
export const PHYSICAL = { placeholder: false, OR: [{ isBundle: false }, { bundleFixed: true }] };

export type StockLevel = {
  name: string;
  number: string | null;
  total: number; // vorhanden, ohne ausgemusterte
  broken: number; // davon defekt oder in Reparatur
  owned: number; // einsatzbereit insgesamt
  tied: number; // davon fest in Einheiten verbaut
  held: number; // davon bei Personen
  have: number; // einzeln buchbar
  toSpread: number; // auf Standorte verteilbar (Bestand ohne fest verbaute Teile, Defekte zählen mit)
};

const OUT = new Set(["DEFEKT", "REPARATUR", "AUSGEMUSTERT"]);

/** Bestand je Artikel: Defekte und Geräte in Reparatur sind abgezogen, ebenso Teile, die in festen Einheiten stecken. */
export async function stockLevels() {
  const [found, bundleItems, sites, siteRows, personRows, reports] = await Promise.all([
    prisma.article.findMany({ select: { id: true, name: true, number: true, quantity: true, tracking: true, active: true, isBundle: true, bundleFixed: true, placeholder: true, standsForId: true, units: { select: { status: true, siteId: true, holderId: true } } } }),
    prisma.bundleItem.findMany({ select: { bundleId: true, articleId: true, quantity: true } }),
    prisma.site.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.articleStock.findMany(),
    prisma.personStock.findMany({ include: { user: { select: { name: true } } } }),
    // Schäden an Mengenartikeln (ohne Gerät): offene fehlen im einsatzbereiten Bestand, ausgemusterte ganz
    prisma.damageReport.groupBy({ by: ["articleId", "status"], where: { unitId: null, status: { in: ["OFFEN", "REPARATUR", "AUSGEMUSTERT"] } }, _sum: { quantity: true } }),
  ]);
  const damaged = new Map<string, { broken: number; retired: number }>();
  for (const r of reports) {
    const d = damaged.get(r.articleId) ?? { broken: 0, retired: 0 };
    d[r.status === "AUSGEMUSTERT" ? "retired" : "broken"] += r._sum.quantity ?? 0;
    damaged.set(r.articleId, d);
  }
  // Einzeln geführte Artikel zählen ihre Geräte, Mengenartikel ihre Stückzahl. quantity enthält hier noch ausgemusterte Geräte.
  const articles = found.map((a) => {
    const single = a.tracking === "EINZEL";
    const d = damaged.get(a.id);
    const quantity = single ? a.units.length : Math.max(0, a.quantity - (d?.retired ?? 0));
    return { ...a, quantity, broken: single ? 0 : Math.min(quantity, d?.broken ?? 0) };
  });
  const byId = new Map(articles.map((a) => [a.id, a]));
  const items = itemsByBundle(bundleItems);
  const tied = new Map<string, number>();
  for (const a of articles) {
    if (setKind(a) !== "fixed" || !a.active) continue;
    // Eine defekte Einheit bindet ihre Teile weiter, eine ausgemusterte nicht mehr
    const count = Math.max(0, a.quantity - a.units.filter((u) => u.status === "AUSGEMUSTERT").length);
    for (const [part, qty] of setContents(a.id, byId, items)) tied.set(part, (tied.get(part) ?? 0) + qty * count);
  }
  // Material bei Personen: Artikel → Person → Menge. Es ist reserviert und fehlt im frei buchbaren Bestand.
  const held = new Map<string, Map<string, number>>();
  const holders = new Map<string, string>();
  for (const r of personRows) {
    holders.set(r.userId, r.user.name);
    if (r.quantity > 0) held.set(r.articleId, (held.get(r.articleId) ?? new Map<string, number>()).set(r.userId, r.quantity));
  }
  /** Einsatzbereit bei einer Person. */
  const personHave = (id: string, userId: string) => Math.max(0, (held.get(id)?.get(userId) ?? 0) - (byId.get(id)?.units.filter((u) => u.holderId === userId && OUT.has(u.status)).length ?? 0));
  const stock = new Map<string, StockLevel>();
  for (const a of articles) {
    const total = Math.max(0, a.quantity - a.units.filter((u) => u.status === "AUSGEMUSTERT").length);
    const owned = Math.max(0, a.quantity - a.units.filter((u) => OUT.has(u.status)).length - a.broken);
    const t = tied.get(a.id) ?? 0;
    const people = [...(held.get(a.id) ?? [])];
    const away = people.reduce((n, [userId]) => n + personHave(a.id, userId), 0);
    const atPeople = people.reduce((n, [, q]) => n + q, 0);
    stock.set(a.id, { name: a.name, number: a.number, total, broken: total - owned, owned, tied: t, held: atPeople, have: t || atPeople ? Math.max(0, owned - t - away) : owned, toSpread: Math.max(0, a.quantity - a.units.filter((u) => u.status === "AUSGEMUSTERT" && !u.siteId && !u.holderId).length - t - atPeople) });
  }
  // Lose Sets: so oft, wie der Bestand der Teile reicht
  for (const a of articles) {
    if (setKind(a) !== "loose") continue;
    const parts = [...setContents(a.id, byId, items)];
    const possible = parts.length ? Math.max(0, Math.min(...parts.map(([id, qty]) => Math.floor((stock.get(id)?.have ?? 0) / qty)))) : 0;
    stock.set(a.id, { name: a.name, number: a.number, total: possible, broken: 0, owned: possible, tied: 0, held: 0, have: possible, toSpread: 0 });
  }
  // Platzhalter: alle Geräte, die dafür eingesetzt werden können
  const devices = new Map<string, string[]>();
  for (const a of articles) if (a.standsForId && a.active && !a.placeholder) devices.set(a.standsForId, [...(devices.get(a.standsForId) ?? []), a.id]);
  for (const a of articles) {
    if (!a.placeholder) continue;
    const n = (devices.get(a.id) ?? []).reduce((sum, id) => sum + (stock.get(id)?.have ?? 0), 0);
    stock.set(a.id, { name: a.name, number: a.number, total: n, broken: 0, owned: n, tied: 0, held: 0, have: n, toSpread: 0 });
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
  /** Was ein Artikel im Bestand belegt: sich selbst, bei losen Sets die Teile. */
  const partsOf = (id: string): [string, number][] => (setKind(byId.get(id) ?? {}) === "loose" ? [...setContents(id, byId, items)] : [[id, 1]]);
  return { stock, articles: byId, items, sites, spread, isSpread, siteHave, partsOf, devices, held, holders, personHave };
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
 * Verteilte Artikel: Jeder Standort wird einzeln geprüft (site). Es zählt, woher das Material kommt: vom Standort des Teams oder ausdrücklich von einem anderen (fromSiteId).
 * Jobs ohne Standort werden gegen den Gesamtbestand geprüft.
 */
export async function stockOverview() {
  const [all, levels] = await Promise.all([
    prisma.jobPosition.findMany({
      where: { kind: "ARTICLE", articleId: { not: null }, booking: { status: { not: "ABGESAGT" } } },
      select: { id: true, parentId: true, bundleChild: true, rentIn: true, articleId: true, quantity: true, bookingId: true, fromSiteId: true, staffRequest: { select: { userId: true, days: { select: { day: { select: { date: true } } } } } }, booking: { select: { number: true, team: { select: { siteId: true } }, days: { select: { date: true } } } } },
    }),
    stockLevels(),
  ]);
  const { stock, articles } = levels;
  const counted = countedPositions(all, articles).filter((r) => !r.rentIn);
  // Von Personen mitgebrachtes Material wird unten für sich gegen den Bestand bei der Person geprüft
  const rows = counted.filter((r) => !r.staffRequest);
  // Datum → Artikel → Job und Herkunft → Menge
  type Use = { bookingId: string; qty: number; number: number; siteId: string | null };
  const use = new Map<string, Map<string, Map<string, Use>>>();
  for (const r of rows) {
    const siteId = r.fromSiteId ?? r.booking.team?.siteId ?? null;
    for (const d of r.booking.days) {
      const k = day(d.date);
      const byArt = use.get(k) ?? new Map<string, Map<string, Use>>();
      const byJob = byArt.get(r.articleId!) ?? new Map<string, Use>();
      const key = `${r.bookingId}|${siteId ?? ""}`;
      const cur = byJob.get(key) ?? { bookingId: r.bookingId, qty: 0, number: r.booking.number, siteId };
      cur.qty += r.quantity;
      byJob.set(key, cur);
      byArt.set(r.articleId!, byJob);
      use.set(k, byArt);
    }
  }
  const shortages = new Map<string, Shortage[]>();
  const check = (articleId: string, date: string, jobs: Use[], have: number, affected = jobs, site?: string, person?: string) => {
    const s = stock.get(articleId);
    const need = jobs.reduce((n, x) => n + x.qty, 0);
    if (!s || need <= have) return;
    for (const { bookingId } of affected) {
      const list = shortages.get(bookingId) ?? [];
      const others = [...new Set(jobs.filter((x) => x.bookingId !== bookingId).map((x) => x.number))];
      const ex = list.find((x) => x.articleId === articleId);
      if (!ex) list.push({ articleId, name: s.name, number: s.number, need, have, date, others, site, person });
      else if (need - have > ex.need - ex.have) Object.assign(ex, { need, have, date, others, site, person });
      shortages.set(bookingId, list);
    }
  };
  for (const [date, byArt] of use) {
    for (const [articleId, byJob] of byArt) {
      const jobs = [...byJob.values()];
      const total = stock.get(articleId)?.have ?? 0;
      if (!levels.isSpread(articleId)) {
        check(articleId, date, jobs, total);
        continue;
      }
      check(articleId, date, jobs, total, jobs.filter((x) => !x.siteId));
      for (const site of levels.sites) {
        const mine = jobs.filter((x) => x.siteId === site.id);
        check(articleId, date, mine, levels.siteHave(articleId, site.id), mine, site.name);
      }
    }
  }
  const brought = new Map<string, { articleId: string; userId: string; date: string; jobs: Use[] }>();
  for (const r of counted) {
    if (!r.staffRequest) continue;
    const { userId, days } = r.staffRequest;
    for (const { day: d } of days) {
      const date = day(d.date);
      const key = `${date}|${r.articleId}|${userId}`;
      const cur = brought.get(key) ?? { articleId: r.articleId!, userId, date, jobs: [] };
      cur.jobs.push({ bookingId: r.bookingId, qty: r.quantity, number: r.booking.number, siteId: null });
      brought.set(key, cur);
    }
  }
  for (const b of brought.values()) check(b.articleId, b.date, b.jobs, levels.personHave(b.articleId, b.userId), b.jobs, undefined, levels.holders.get(b.userId));
  return { shortages, stock, use, levels };
}
/**
 * Für den Positionen-Editor: je Artikel der eigene Bestand und der höchste Bedarf anderer Jobs an den Tagen dieses Jobs.
 * Hat das Team einen Standort, zählt der Bestand dort und was von dort entnommen wird.
 * elsewhere: was an den übrigen Standorten an diesen Tagen noch frei ist, zum Zubuchen (ohne Abzug dieses Jobs).
 */
export async function availabilityFor(bookingId: string) {
  const [{ stock, use, levels }, job] = await Promise.all([
    stockOverview(),
    prisma.bookingRequest.findUniqueOrThrow({ where: { id: bookingId }, select: { days: { select: { date: true } }, team: { select: { name: true, site: { select: { id: true, name: true } } } } } }),
  ]);
  const site = job.team?.site ?? null;
  /** Höchster Tagesbedarf anderer Jobs, bei verteilten Artikeln nur an diesem Standort. */
  const otherNeed = (siteId: string | null) => {
    const out: Record<string, number> = {};
    for (const d of job.days) {
      for (const [articleId, byJob] of use.get(day(d.date)) ?? []) {
        const local = !!siteId && levels.isSpread(articleId);
        const n = [...byJob.values()].filter((x) => x.bookingId !== bookingId && (!local || x.siteId === siteId)).reduce((s, x) => s + x.qty, 0);
        out[articleId] = Math.max(out[articleId] ?? 0, n);
      }
    }
    return out;
  };
  const other = otherNeed(site?.id ?? null);
  const have = Object.fromEntries([...stock].map(([id, s]) => [id, site ? levels.siteHave(id, site.id) : s.have])) as Record<string, number>;
  const isPlaceholder = (id: string) => !!levels.articles.get(id)?.placeholder;
  const elsewhere = !site ? [] : levels.sites.filter((s) => s.id !== site.id).map((s) => {
    const need = otherNeed(s.id);
    const free: Record<string, number> = {};
    for (const id of stock.keys()) {
      if (isPlaceholder(id) || !levels.isSpread(id) || levels.siteHave(id, s.id) <= 0) continue;
      const parts = levels.partsOf(id);
      free[id] = Math.max(0, Math.min(...parts.map(([p, qty]) => Math.floor((levels.siteHave(p, s.id) - (need[p] ?? 0)) / qty))));
    }
    return { id: s.id, name: s.name, free };
  });
  // Materialpool des Teams: was am Standort liegt. Platzhalter und noch nicht verteilte Artikel bleiben wählbar.
  const pool = site ? [...stock.keys()].filter((id) => isPlaceholder(id) || !levels.isSpread(id) || have[id] > 0) : null;
  const unspread = site ? [...stock.keys()].filter((id) => !isPlaceholder(id) && !levels.isSpread(id)) : [];
  return { have, other, tied: Object.fromEntries([...stock].filter(([, s]) => s.tied > 0).map(([id, s]) => [id, s.tied])) as Record<string, number>, site, team: job.team?.name ?? null, pool, unspread, elsewhere, levels };
}
