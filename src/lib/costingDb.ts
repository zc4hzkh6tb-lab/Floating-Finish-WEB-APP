import "server-only";
import type { BookingStatus } from "@prisma/client";
import { prisma } from "./db";
import { getSettings } from "./settings";
import { purchases } from "./tracking";
import { DEFAULTS, defaultsSchema, deviceCalc, setCalc, type Part, type Rules } from "./costing";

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

/** Kosten je Miettag und Preisvorschlag für alle Artikel, Bundles und Anlagen. */
export async function loadCatalog() {
  const [rules, found, rigs] = await Promise.all([
    getRules(),
    prisma.article.findMany({
      orderBy: [{ number: "asc" }, { name: "asc" }],
      select: { id: true, number: true, name: true, kind: true, categoryId: true, active: true, quantity: true, unit: true, tracking: true, units: { select: { status: true, purchasePrice: true } }, movements: { where: { type: "ZUGANG" }, select: { type: true, quantity: true, unitPrice: true } }, purchasePrice: true, rentalPrice: true, isBundle: true, costing: true, bundleItems: { orderBy: { sortOrder: "asc" }, select: { articleId: true, quantity: true } } },
    }),
    prisma.rig.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, active: true, costing: true, items: { orderBy: { article: { name: "asc" } }, select: { articleId: true, quantity: true } } } }),
  ]);
  // Neupreis: Einkaufspreis am Artikel, ohne Eintrag der Durchschnitt der echten Kaufpreise
  const articles = found.map(({ units, movements, ...a }) => ({ ...a, purchasePrice: a.purchasePrice ?? purchases({ tracking: a.tracking, units, movements }).average }));
  type Row = (typeof articles)[number];
  const byId = new Map(articles.map((a) => [a.id, a]));
  const isSet = (a: Row) => a.isBundle && a.bundleItems.length > 0;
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
      const r = setCalc(partsOf(a.bundleItems), a.costing ?? {}, rules);
      v = { cost: r.cost || null, suggested: r.suggested, incomplete: r.noCost > 0 || r.noPrice > 0 };
    } else {
      const r = deviceCalc({ ...a.costing, newPrice: a.costing?.newPrice ?? a.purchasePrice }, a.kind, rules);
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

  return {
    rules,
    articles: articles.map((a) => ({ ...a, ...value(a.id), isSet: isSet(a) })),
    rigs: rigs.map((r) => {
      const parts = partsOf(r.items);
      const c = setCalc(parts, r.costing ?? {}, rules);
      return { ...r, parts, cost: c.cost || null, suggested: c.suggested, incomplete: c.noCost > 0 || c.noPrice > 0 };
    }),
    partsOf,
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

/** Rechnerischer Verschleiß des eigenen Materials in einem Job (kein Geld, das direkt abfließt). */
export async function ownMaterialCost(bookingId: string) {
  const [positions, days, catalog] = await Promise.all([
    prisma.jobPosition.findMany({ where: { bookingId, kind: "ARTICLE", rentIn: false, articleId: { not: null } }, select: { articleId: true, quantity: true, children: { where: { bundleChild: true }, select: { id: true } } } }),
    prisma.bookingDay.count({ where: { bookingId } }),
    loadCatalog(),
  ]);
  const byId = new Map(catalog.articles.map((a) => [a.id, a]));
  let total = 0;
  let missing = 0;
  for (const p of positions) {
    if (p.children.length) continue; // Bundle: die Teile stehen als eigene Zeilen im Job
    const a = byId.get(p.articleId!);
    if (a?.cost == null) missing++;
    else total += a.cost * p.quantity * Math.max(1, days);
  }
  return { total, missing };
}
