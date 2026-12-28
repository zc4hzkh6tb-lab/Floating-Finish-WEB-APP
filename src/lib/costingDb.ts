import "server-only";
import type { BookingStatus } from "@prisma/client";
import { prisma } from "./db";
import { getSettings } from "./settings";
import { purchases } from "./tracking";
import { DEFAULTS, defaultsSchema, deviceCalc, deviceCosts, lineSums, roundUp, setCalc, realisedShare, yearly, type DeviceCosts, type Part, type Rules } from "./costing";
import { jobCalc } from "./calc";
import { setKind } from "./sets";
import { countedPositions } from "./stock";

export const DEFAULTS_KEY = "kalkulation_vorgaben";

export async function getRules(): Promise<Rules> {
  const [row, settings] = await Promise.all([prisma.setting.findUnique({ where: { key: DEFAULTS_KEY } }), getSettings()]);
  let saved = DEFAULTS;
  try {
    const p = defaultsSchema.safeParse(JSON.parse(row?.value ?? "null"));
    if (p.success) saved = p.data;
  } catch {}
  return { ...saved, scale: settings.miet_staffel };
}

type Range = { from: Date; to: Date };
const todayRange = (): Range => {
  const d = new Date(new Date().toISOString().slice(0, 10));
  return { from: d, to: d };
};

/**
 * Kosten je Miettag und Preisvorschlag für alle Artikel, Bundles und Anlagen.
 * Abos zählen, wenn sie im angegebenen Zeitraum laufen (Standard: heute).
 */
export async function loadCatalog(range: Range = todayRange()) {
  const [rules, found, rigs, costs, reports] = await Promise.all([
    getRules(),
    prisma.article.findMany({
      orderBy: [{ number: "asc" }, { name: "asc" }],
      select: { id: true, number: true, name: true, kind: true, categoryId: true, active: true, quantity: true, unit: true, purchasePrice: true, rentalPrice: true, isBundle: true, bundleFixed: true, placeholder: true, costing: true, tracking: true, units: { select: { status: true, purchasePrice: true } }, movements: { where: { type: "ZUGANG" }, select: { type: true, quantity: true, unitPrice: true } }, bundleItems: { orderBy: { sortOrder: "asc" }, select: { articleId: true, quantity: true } } },
    }),
    prisma.rig.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, active: true, costing: true, items: { orderBy: { article: { name: "asc" } }, select: { articleId: true, quantity: true } } } }),
    prisma.runningCost.findMany({ where: { AND: [{ OR: [{ startDate: null }, { startDate: { lte: range.to } }] }, { OR: [{ endDate: null }, { endDate: { gte: range.from } }] }] }, orderBy: [{ type: "desc" }, { createdAt: "asc" }], include: { articles: { select: { id: true } } } }),
    // Ausgemusterte Stücke von Mengenartikeln, sie stehen nur in den Schadensmeldungen
    prisma.damageReport.groupBy({ by: ["articleId"], where: { unitId: null, status: "AUSGEMUSTERT" }, _sum: { quantity: true } }),
  ]);
  const reported = new Map(reports.map((r) => [r.articleId, r._sum.quantity ?? 0]));
  // Neupreis: Einkaufspreis am Artikel, ohne Eintrag der Durchschnitt der echten Kaufpreise
  const articles = found.map(({ units, movements, ...a }) => ({ ...a, retired: a.tracking === "EINZEL" ? units.filter((u) => u.status === "AUSGEMUSTERT").length : (reported.get(a.id) ?? 0), purchasePrice: a.purchasePrice ?? purchases({ tracking: a.tracking, units, movements }).average }));
  type Row = (typeof articles)[number];
  const byId = new Map(articles.map((a) => [a.id, a]));
  const isSet = (a: Row) => a.isBundle && a.bundleItems.length > 0;
  /** Eigene Stücke eines Artikels. Lose Sets haben keine, dort zählen die Teile. */
  const pieces = (id: string) => {
    const a = byId.get(id);
    return !a || !a.active || a.placeholder || setKind(a) === "loose" ? 0 : Math.max(0, a.quantity - a.retired);
  };
  const piecesOf = (c: { articles: { id: string }[] }) => c.articles.reduce((n, a) => n + pieces(a.id), 0);
  const linesOf = new Map<string, typeof costs>();
  for (const c of costs) for (const a of c.articles) linesOf.set(a.id, [...(linesOf.get(a.id) ?? []), c]);
  const input = (a: Row) => ({ ...a.costing, newPrice: isSet(a) ? (a.costing?.extraPurchase ?? null) : (a.costing?.newPrice ?? a.purchasePrice), lines: lineSums(linesOf.get(a.id) ?? [], piecesOf) });
  /** Eigene Kosten eines Stücks ohne die Teile eines Sets. */
  const own = new Map<string, DeviceCosts>(articles.map((a) => [a.id, isSet(a) ? deviceCosts({ newPrice: input(a).newPrice, lines: input(a).lines }, "GERAET", rules) : deviceCosts(input(a), a.kind, rules)]));
  type Value = { cost: number | null; suggested: number | null; incomplete: boolean };
  const done = new Map<string, Value>();
  const open = new Set<string>(); // Bundles in Bundles: Kreise abfangen

  const value = (id: string): Value => {
    const known = done.get(id);
    if (known) return known;
    const a = byId.get(id);
    if (!a || open.has(id)) return { cost: null, suggested: null, incomplete: true };
    open.add(id);
    let v: Value;
    if (isSet(a)) {
      const r = setCalc(setParts(a), a.costing ?? {}, rules);
      v = { cost: r.cost || null, suggested: r.suggested, incomplete: r.noCost > 0 || r.noPrice > 0 };
    } else {
      const r = deviceCalc(input(a), a.kind, rules);
      v = { cost: r?.costPerDay ?? null, suggested: r?.suggested ?? null, incomplete: !r };
    }
    open.delete(id);
    done.set(id, v);
    return v;
  };
  /** Teile mit ihrem Mietpreis; ohne eingetragenen Preis zählt der Vorschlag. */
  const partsOf = (items: { articleId: string; quantity: number }[]): Part[] =>
    items.map((i) => {
      const a = byId.get(i.articleId);
      const v = value(i.articleId);
      return { id: i.articleId, name: a?.name ?? "?", quantity: i.quantity, price: a?.rentalPrice ?? v.suggested, cost: v.cost };
    });
  /** Teile eines Sets. Kosten und Abos, die am Set selbst hängen, stehen als eigene Zeile dabei. */
  const setParts = (a: Row): Part[] => {
    const parts = partsOf(a.bundleItems);
    const c = deviceCosts({ newPrice: null, lines: input(a).lines }, "GERAET", rules);
    const cost = c.annual / c.daysPerYear + c.perDay + c.perJob / rules.general.avgDays;
    return cost > 0 ? [...parts, { id: "", name: "Laufende Kosten und Abos des Sets", quantity: 1, price: roundUp((cost * (1 + rules.kinds.GERAET.profitPct / 100)) / realisedShare(rules)), cost }] : parts;
  };
  /** Ein Set in alles zerlegen, was eigene Kosten hat: das Set selbst und seine Teile über alle Ebenen. */
  const explode = (id: string, quantity: number, path: string[] = []): { id: string; quantity: number }[] => {
    const a = byId.get(id);
    if (!a || path.includes(id)) return [];
    return [{ id, quantity }, ...(isSet(a) ? a.bundleItems.flatMap((i) => explode(i.articleId, quantity * i.quantity, [...path, id])) : [])];
  };

  return {
    rules,
    articles: articles.map((a) => ({ ...a, ...value(a.id), isSet: isSet(a) })),
    rigs: rigs.map((r) => {
      const parts = partsOf(r.items);
      const c = setCalc(parts, r.costing ?? {}, rules);
      return { ...r, parts, cost: c.cost || null, suggested: c.suggested, incomplete: c.noCost > 0 || c.noPrice > 0 };
    }),
    setParts,
    costs,
    linesOf,
    own,
    pieces,
    piecesOf,
    explode,
    byId,
  };
}
export type Catalog = Awaited<ReturnType<typeof loadCatalog>>;

/** Auswahl für den Paketrechner. ref: a:<Artikel> oder r:<Anlage>. */
export type Choice = { ref: string; name: string; group: string; cost: number; price: number; incomplete: boolean };
export function materialChoices(c: Catalog): Choice[] {
  return [
    ...c.rigs.filter((r) => r.active).map((r) => ({ ref: `r:${r.id}`, name: r.name, group: "Anlagen", cost: r.cost ?? 0, price: r.costing?.price ?? r.suggested ?? 0, incomplete: r.incomplete })),
    ...c.articles.filter((a) => a.active).map((a) => ({ ref: `a:${a.id}`, name: a.name, group: a.isSet ? "Sets" : "Einzelgeräte", cost: a.cost ?? 0, price: a.rentalPrice ?? a.suggested ?? 0, incomplete: a.incomplete })),
  ];
}

/** Tagessätze je Position: eingetragen, sonst Ø der Tagessätze aus den Personalakten und Aufschlag aus den Vorgaben. */
export async function crewRates(rules: Rules) {
  const list = await prisma.position.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { crewRate: true, users: { where: { active: true, dayRate: { not: null } }, select: { dayRate: true } } } });
  return list.map((p) => {
    const average = p.users.length ? p.users.reduce((n, u) => n + (u.dayRate ?? 0), 0) / p.users.length : null;
    const cost = p.crewRate?.dayCost ?? average;
    const suggestedPrice = cost == null ? null : cost * (1 + rules.general.crewProfitPct / 100);
    return { id: p.id, name: p.name, dayCost: p.crewRate?.dayCost ?? null, dayPrice: p.crewRate?.dayPrice ?? null, average, people: p.users.length, suggestedPrice, cost: cost ?? 0, price: p.crewRate?.dayPrice ?? suggestedPrice ?? 0 };
  });
}
export type CrewChoice = Awaited<ReturnType<typeof crewRates>>[number];

const BOOKED: BookingStatus[] = ["BESTAETIGT", "IN_PLANUNG", "GEPLANT", "DURCHGEFUEHRT", "ABGERECHNET"];

/** Echte Zahlen der letzten 12 Monate aus Jobs und Schadensmeldungen, je Stück im Bestand. */
export async function actualUse(articleId: string, stock: number) {
  const to = new Date();
  const from = new Date(to.getTime() - 365 * 864e5);
  const [positions, repairs] = await Promise.all([
    prisma.jobPosition.findMany({ where: { articleId, rentIn: false, booking: { status: { in: BOOKED }, days: { some: { date: { gte: from, lte: to } } } } }, select: { quantity: true, booking: { select: { days: { where: { date: { gte: from, lte: to } }, select: { id: true } } } } } }),
    prisma.damageReport.aggregate({ where: { articleId, createdAt: { gte: from } }, _sum: { cost: true }, _count: true }),
  ]);
  const n = Math.max(1, stock);
  return { days: positions.reduce((s, p) => s + p.quantity * p.booking.days.length, 0) / n, repair: (repairs._sum.cost ?? 0) / n, reports: repairs._count };
}

export type MaterialSum = { wear: number; entered: number; estimated: number; subs: number; usage: number };
const zero = (): MaterialSum => ({ wear: 0, entered: 0, estimated: 0, subs: 0, usage: 0 });
export const sumOf = (m: MaterialSum) => m.wear + m.entered + m.estimated + m.subs + m.usage;
const add = (a: MaterialSum, b: MaterialSum) => {
  for (const k of Object.keys(a) as (keyof MaterialSum)[]) a[k] += b[k];
  return a;
};
/** Anteil eines Artikels an einem Job nach Plan: Jahreskosten geteilt durch die erwarteten Miettage. */
const planned = (o: DeviceCosts, quantity: number, days: number): MaterialSum => {
  const n = (quantity * days) / o.daysPerYear;
  return { wear: o.depreciation * n, entered: o.entered * n, estimated: o.estimated * n, subs: o.subs * n, usage: o.perDay * quantity * days + o.perJob * quantity };
};

/** Eigenes Material je Job: Zumiete, Platzhalter und Teile fester Einheiten zählen nicht extra. */
async function ownPositions(bookingIds: string[], catalog: Catalog) {
  const rows = await prisma.jobPosition.findMany({ where: { bookingId: { in: bookingIds }, kind: "ARTICLE", articleId: { not: null } }, select: { id: true, bookingId: true, parentId: true, bundleChild: true, articleId: true, quantity: true, rentIn: true } });
  const jobs = new Map<string, Map<string, number>>();
  for (const p of countedPositions(rows, catalog.byId)) {
    if (p.rentIn) continue;
    const job = jobs.get(p.bookingId) ?? new Map<string, number>();
    jobs.set(p.bookingId, job.set(p.articleId!, (job.get(p.articleId!) ?? 0) + p.quantity));
  }
  return jobs;
}
const noPrice = (catalog: Catalog, id: string) => {
  const a = catalog.byId.get(id)!;
  return !(a.isBundle && a.bundleItems.length > 0) && !((a.costing?.newPrice ?? a.purchasePrice ?? 0) > 0);
};
/** Abos ohne Gerät: Anteil je Job nach den erwarteten Veranstaltungstagen im Jahr. */
const generalShare = (c: Catalog["costs"][number], days: number, rules: Rules) => (c.per === "MIETTAG" ? c.amount * days : c.per === "EINSATZ" ? c.amount : ((yearly(c) ?? 0) * days) / rules.general.jobDaysPerYear);
const isGeneral = (c: Catalog["costs"][number]) => c.type === "ABO" && c.articles.length === 0;

/** Eigene Kosten eines Jobs nach Plan (Wertverlust, laufende Kosten, Abos), nicht im Deckungsbeitrag enthalten. */
export async function jobMaterialCost(bookingId: string) {
  const dates = (await prisma.bookingDay.findMany({ where: { bookingId }, orderBy: { date: "asc" }, select: { date: true } })).map((d) => d.date);
  const catalog = await loadCatalog(dates.length ? { from: dates[0], to: dates[dates.length - 1] } : undefined);
  const days = Math.max(1, dates.length);
  const job = (await ownPositions([bookingId], catalog)).get(bookingId) ?? new Map<string, number>();
  const missing = new Set<string>();
  const rows = [...job].map(([id, quantity]) => {
    const sum = zero();
    for (const x of catalog.explode(id, quantity)) {
      add(sum, planned(catalog.own.get(x.id)!, x.quantity, days));
      if (noPrice(catalog, x.id)) missing.add(x.id);
    }
    return { id, name: catalog.byId.get(id)!.name, quantity, sum, total: sumOf(sum) };
  });
  const general = catalog.costs.filter(isGeneral).map((c) => ({ id: c.id, name: c.name, total: generalShare(c, days, catalog.rules) }));
  const sum = rows.reduce((n, r) => add(n, r.sum), zero());
  sum.subs += general.reduce((n, g) => n + g.total, 0);
  return { days, rows: rows.sort((a, b) => b.total - a.total), general, sum, total: sumOf(sum), missing: missing.size };
}

const DONE: BookingStatus[] = ["DURCHGEFUEHRT", "ABGERECHNET"];
const DAY = 864e5;

/**
 * Eigene Materialkosten eines Jahres (laufendes Jahr: bis heute), verteilt auf die wirklich durchgeführten Jobs.
 * Jedes Gerät legt seine Kosten auf die Tage um, an denen es im Einsatz war. Was nie im Einsatz war, bleibt offen stehen.
 */
export async function materialReport(year: number) {
  const from = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year, 11, 31));
  const today = todayRange().to;
  const to = today < end ? today : end;
  const yearDays = (+end - +from) / DAY + 1;
  const part = Math.max(0, (+to - +from) / DAY + 1) / yearDays;
  const [catalog, all] = await Promise.all([loadCatalog({ from, to }), prisma.bookingRequest.findMany({ where: { status: { in: BOOKED }, days: { some: { date: { gte: from, lte: end } } } }, select: { id: true, number: true, eventName: true, status: true, days: { orderBy: { date: "asc" }, select: { date: true } } } })]);
  // Ein Job zählt in dem Jahr, in dem er beginnt, wie in den übrigen Auswertungen
  const mine = all.filter((b) => b.days[0].date >= from);
  const done = mine.filter((b) => DONE.includes(b.status));
  const waiting = mine.filter((b) => !DONE.includes(b.status) && b.days[b.days.length - 1].date < today).length;
  const positions = await ownPositions(done.map((b) => b.id), catalog);

  const use = new Map<string, { pieceDays: number; pieces: number }>();
  const jobs = done.map((b) => {
    const items = [...(positions.get(b.id) ?? [])].flatMap(([id, q]) => catalog.explode(id, q));
    for (const x of items) {
      const u = use.get(x.id) ?? { pieceDays: 0, pieces: 0 };
      use.set(x.id, { pieceDays: u.pieceDays + x.quantity * b.days.length, pieces: u.pieces + x.quantity });
    }
    return { id: b.id, number: b.number, name: b.eventName, date: b.days[0].date, days: b.days.length, items };
  });
  const jobDays = jobs.reduce((n, j) => n + j.days, 0);

  // Abos taggenau nach ihrer Laufzeit
  const subs = new Map<string, number>();
  let generalFixed = 0;
  let homeless = 0; // Abo hängt nur an Geräten ohne Bestand
  for (const c of catalog.costs.filter((x) => x.type === "ABO")) {
    const y = yearly(c);
    if (y == null) continue;
    const a = Math.max(+from, +(c.startDate ?? from));
    const b = Math.min(+to, +(c.endDate ?? to));
    const cost = (y * Math.max(0, (b - a) / DAY + 1)) / yearDays;
    const n = catalog.piecesOf(c);
    if (isGeneral(c)) generalFixed += cost;
    else if (!n) homeless += c.perPiece ? 0 : cost;
    else for (const x of c.articles) subs.set(x.id, (subs.get(x.id) ?? 0) + (cost * catalog.pieces(x.id)) / (c.perPiece ? 1 : n));
  }
  const articles = catalog.articles
    .filter((a) => catalog.pieces(a.id) > 0 || use.has(a.id))
    .map((a) => {
      const o = catalog.own.get(a.id)!;
      const u = use.get(a.id) ?? { pieceDays: 0, pieces: 0 };
      const pieces = catalog.pieces(a.id);
      const n = pieces * part;
      const sum: MaterialSum = { wear: o.depreciation * n, entered: o.entered * n, estimated: o.estimated * n, subs: subs.get(a.id) ?? 0, usage: o.perDay * u.pieceDays + o.perJob * u.pieces };
      const fixed = sumOf(sum) - sum.usage;
      return { id: a.id, name: a.name, isSet: a.isSet, pieces, pieceDays: u.pieceDays, plannedDays: a.isSet ? 0 : o.daysPerYear * n, sum, total: sumOf(sum), fixed, rate: u.pieceDays > 0 ? fixed / u.pieceDays : null, planRate: o.annual / o.daysPerYear, noPrice: noPrice(catalog, a.id) };
    });
  const byId = new Map(articles.map((a) => [a.id, a]));
  const general = catalog.costs.filter(isGeneral);
  const rows = await Promise.all(
    jobs.map(async ({ items, ...j }) => {
      let plan = general.reduce((n, c) => n + generalShare(c, j.days, catalog.rules), 0);
      let actual = (generalFixed * j.days) / jobDays + general.filter((c) => yearly(c) == null).reduce((n, c) => n + generalShare(c, j.days, catalog.rules), 0);
      for (const x of items) {
        const o = catalog.own.get(x.id)!;
        plan += sumOf(planned(o, x.quantity, j.days));
        actual += (byId.get(x.id)!.rate ?? 0) * x.quantity * j.days + o.perDay * x.quantity * j.days + o.perJob * x.quantity;
      }
      const calc = await jobCalc(j.id);
      return { ...j, revenue: calc.revenue, direct: calc.cost, margin: calc.margin, plan, actual, result: calc.margin - actual };
    }),
  );
  const generalUse = general.filter((c) => yearly(c) == null).reduce((n, c) => n + jobs.reduce((m, j) => m + generalShare(c, j.days, catalog.rules), 0), 0);
  const sum = articles.reduce((n, a) => add(n, a.sum), zero());
  sum.subs += generalFixed + homeless;
  sum.usage += generalUse;
  const total = sumOf(sum);
  const onJobs = rows.reduce((n, r) => n + r.actual, 0);
  return { from, to, running: to < end, jobs: rows.sort((a, b) => +a.date - +b.date), articles: articles.sort((a, b) => b.total - a.total), sum, total, onJobs, idle: total - onJobs, planned: rows.reduce((n, r) => n + r.plan, 0), jobDays, waiting, general: generalFixed + generalUse, missing: articles.filter((a) => a.noPrice).length };
}
