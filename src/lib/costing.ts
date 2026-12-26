// Kostenrechner: reine Rechenfunktionen für Server und Client. Alle Beträge netto.
import type { ArticleKind } from "@prisma/client";
import { z } from "zod";
import { rentFactor } from "./pricing";

// ---------- Eingaben ----------

/** Liest deutsche Zahlen: „1.200,50“, „1.200“ und „1200.5“. Leer oder ungültig = null. */
export function parseNum(v: unknown): number | null {
  let s = String(v ?? "").replace(/[\s€%]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^-?\d*\.?\d+$|^-?\d+\.$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
/** Zahl für ein Eingabefeld, mit Komma und ohne Tausenderpunkt. */
export const numText = (n: number | null | undefined) => (n == null ? "" : String(Math.round(n * 100) / 100).replace(".", ","));

/** Verkaufspreise glatt aufrunden: bis 10 € auf 0,50, bis 100 € auf 1, bis 500 € auf 5, darüber auf 10. */
export function roundUp(n: number) {
  const step = n < 10 ? 0.5 : n < 100 ? 1 : n < 500 ? 5 : 10;
  return Math.ceil(Math.round((n / step) * 1e6) / 1e6) * step;
}

// ---------- Vorgaben ----------

const amount = z.number().finite().min(0).max(1e9);
const pct = amount.max(1000);
const kindSchema = z.object({ lifeYears: amount.positive(), daysPerYear: amount.positive(), residualPct: pct.max(100), carePct: pct, maintenancePct: pct, repairPct: pct, otherPct: pct, profitPct: pct });
export type KindDefaults = z.infer<typeof kindSchema>;
export const KIND_FIELDS: [keyof KindDefaults, string][] = [
  ["lifeYears", "Betriebszeit (Jahre)"],
  ["daysPerYear", "Miettage pro Jahr"],
  ["residualPct", "Restwert %"],
  ["carePct", "Pflege % / Jahr"],
  ["maintenancePct", "Wartung % / Jahr"],
  ["repairPct", "Reparatur % / Jahr"],
  ["otherPct", "Versicherung, Lager % / Jahr"],
  ["profitPct", "Gewinnaufschlag %"],
];
const generalSchema = z.object({ avgDays: amount.min(1).max(60), setDiscountPct: pct.max(100), minProfitPct: pct, overheadPct: pct, crewProfitPct: pct, travelMarkupPct: pct, mealPerDay: amount, hotelPerNight: amount, kmVan: amount, kmCar: amount });
export type GeneralDefaults = z.infer<typeof generalSchema>;
export const GENERAL_FIELDS: [keyof GeneralDefaults, string, string][] = [
  ["avgDays", "Übliche Mietdauer (Tage)", "Gleicht die Mietstaffel aus: Ab Tag 2 zahlt der Kunde weniger, die Kosten bleiben aber jeden Tag gleich."],
  ["setDiscountPct", "Set-Nachlass (%)", "Abzug von der Summe der Einzelmieten bei Sets und Anlagen."],
  ["minProfitPct", "Mindestgewinn (%)", "Sets, Anlagen und Pakete werden nie günstiger vorgeschlagen als Kosten plus diesen Aufschlag."],
  ["overheadPct", "Gemeinkosten (%)", "Büro, Werbung, Software, Versicherungen. Aufschlag auf die Kosten eines Pakets."],
  ["crewProfitPct", "Aufschlag Personal (%)", "Vom Einkaufs- zum Verkaufs-Tagessatz, wenn kein eigener Satz eingetragen ist."],
  ["travelMarkupPct", "Aufschlag Reisekosten (%)", "Auf Fahrt, Verpflegung und Übernachtung."],
  ["mealPerDay", "Verpflegung je Person und Tag (€)", ""],
  ["hotelPerNight", "Übernachtung je Person und Nacht (€)", ""],
  ["kmVan", "Transporter je km (€)", "Sprit, Verschleiß, Wertverlust."],
  ["kmCar", "Pkw je km (€)", ""],
];
export const KINDS = ["GERAET", "ZUBEHOER", "KABEL", "VERBRAUCH"] as const satisfies readonly ArticleKind[];
export const defaultsSchema = z.object({ kinds: z.object({ GERAET: kindSchema, ZUBEHOER: kindSchema, KABEL: kindSchema, VERBRAUCH: kindSchema }), general: generalSchema });
export type Defaults = z.infer<typeof defaultsSchema>;
/** Startwerte sind Annahmen und unter „Vorgaben“ änderbar. */
export const DEFAULTS: Defaults = {
  kinds: {
    GERAET: { lifeYears: 5, daysPerYear: 30, residualPct: 10, carePct: 2, maintenancePct: 3, repairPct: 5, otherPct: 3, profitPct: 30 },
    ZUBEHOER: { lifeYears: 7, daysPerYear: 30, residualPct: 5, carePct: 1, maintenancePct: 1, repairPct: 3, otherPct: 2, profitPct: 30 },
    KABEL: { lifeYears: 6, daysPerYear: 30, residualPct: 0, carePct: 2, maintenancePct: 1, repairPct: 6, otherPct: 2, profitPct: 30 },
    VERBRAUCH: { lifeYears: 1, daysPerYear: 1, residualPct: 0, carePct: 0, maintenancePct: 0, repairPct: 0, otherPct: 0, profitPct: 30 },
  },
  general: { avgDays: 2, setDiscountPct: 15, minProfitPct: 10, overheadPct: 10, crewProfitPct: 25, travelMarkupPct: 10, mealPerDay: 28, hotelPerNight: 90, kmVan: 0.6, kmCar: 0.3 },
};
export type Rules = Defaults & { scale: string };

/** Anteil vom Listen-Tagespreis, der bei üblicher Mietdauer je Tag wirklich hereinkommt (2 Tage bei 100/50 % = 0,75). */
export function realisedShare(rules: Rules) {
  const d = Math.max(1, rules.general.avgDays);
  // krumme Mietdauern zwischen den ganzen Tagen anteilig
  const lo = Math.floor(d);
  const f = rentFactor(lo, rules.scale) + (rentFactor(lo + 1, rules.scale) - rentFactor(lo, rules.scale)) * (d - lo);
  return f > 0 ? f / d : 1;
}

// ---------- Einzelgerät ----------

export type DeviceInput = { newPrice: number | null; residualPct?: number | null; lifeYears?: number | null; daysPerYear?: number | null; care?: number | null; maintenance?: number | null; repair?: number | null; other?: number | null; profitPct?: number | null };

/** Vorschlagswerte für alle Felder, die leer bleiben dürfen. */
export function deviceSuggestions(newPrice: number, kind: ArticleKind, rules: Rules) {
  const k = rules.kinds[kind];
  const of = (p: number) => (newPrice * p) / 100;
  return { residualPct: k.residualPct, lifeYears: k.lifeYears, daysPerYear: k.daysPerYear, care: of(k.carePct), maintenance: of(k.maintenancePct), repair: of(k.repairPct), other: of(k.otherPct), profitPct: k.profitPct };
}

/** Kosten und nötiger Mietpreis je Stück. Null ohne Neupreis. */
export function deviceCalc(input: DeviceInput, kind: ArticleKind, rules: Rules) {
  const newPrice = input.newPrice;
  if (newPrice == null || newPrice <= 0) return null;
  const s = deviceSuggestions(newPrice, kind, rules);
  const v = <K extends keyof typeof s>(k: K) => input[k] ?? s[k];
  const share = realisedShare(rules);
  const consumable = kind === "VERBRAUCH";
  // Verbrauchsmaterial ist nach einem Einsatz weg, verteilt auf die übliche Mietdauer
  const daysPerYear = consumable ? Math.max(1, rules.general.avgDays) : Math.max(0.1, v("daysPerYear"));
  const lifeYears = consumable ? 1 : Math.max(0.1, v("lifeYears"));
  const depreciation = consumable ? newPrice : (newPrice * (1 - Math.min(100, v("residualPct")) / 100)) / lifeYears;
  const running = consumable ? 0 : v("care") + v("maintenance") + v("repair") + v("other");
  const annual = depreciation + running;
  const costPerDay = annual / daysPerYear;
  const target = costPerDay * (1 + v("profitPct") / 100);
  return { depreciation, running, annual, costPerDay, target, share, daysPerYear, totalDays: daysPerYear * lifeYears, exact: target / share, suggested: roundUp(target / share), newPrice, runningPerDay: running / daysPerYear, consumable };
}
export type DeviceResult = NonNullable<ReturnType<typeof deviceCalc>>;

/** Was bei einem bestimmten Listenpreis je Tag im Schnitt übrig bleibt und nach wie vielen Miettagen der Neupreis wieder drin ist. */
export function atPrice(r: DeviceResult, price: number) {
  const income = price * r.share;
  const profit = income - r.costPerDay;
  const perDay = income - r.runningPerDay;
  return { income, profit, profitYear: profit * r.daysPerYear, marginPct: income > 0 ? (profit / income) * 100 : 0, paybackDays: perDay > 0 ? Math.ceil(r.newPrice / perDay) : null };
}

// ---------- Sets und Anlagen ----------

export type Part = { id: string; name: string; quantity: number; price: number | null; cost: number | null };

/** Setpreis: Summe der Einzelmieten minus Nachlass, aber nie unter Kosten plus Mindestgewinn. */
export function setCalc(parts: Part[], input: { discountPct?: number | null; extraPurchase?: number | null }, rules: Rules) {
  const extra = deviceCalc({ newPrice: input.extraPurchase ?? null }, "GERAET", rules);
  const sum = parts.reduce((n, p) => n + (p.price ?? 0) * p.quantity, 0) + (extra?.suggested ?? 0);
  const cost = parts.reduce((n, p) => n + (p.cost ?? 0) * p.quantity, 0) + (extra?.costPerDay ?? 0);
  const share = realisedShare(rules);
  const discountPct = Math.min(100, input.discountPct ?? rules.general.setDiscountPct);
  const discounted = sum * (1 - discountPct / 100);
  const floor = (cost * (1 + rules.general.minProfitPct / 100)) / share;
  const best = Math.max(discounted, floor);
  return { sum, cost, share, discountPct, discounted, floor, floorWins: floor > discounted + 0.005, suggested: best > 0 ? roundUp(best) : null, extra, noPrice: parts.filter((p) => p.price == null).length, noCost: parts.filter((p) => p.cost == null).length };
}

// ---------- Pakete ----------

const line = { name: z.string().max(200) };
export const packageSchema = z.object({
  days: amount.int().min(1).max(60), // Veranstaltungstage
  setupDays: amount.max(60), // zusätzliche Tage für Aufbau, Abbau und Reise
  setupPct: pct, // Anteil vom Tagessatz an diesen Tagen
  nights: amount.max(60),
  mealPerDay: amount,
  hotelPerNight: amount,
  km: amount, // einfache Strecke
  vehicles: amount.max(50),
  kmCost: amount,
  tolls: amount, // Maut, Parken, Fähre
  travelMarkupPct: pct,
  discountPct: pct.max(100), // nur auf Technik
  overheadPct: pct,
  profitPct: pct,
  price: amount.nullable(), // eigener Paketpreis, null = Empfehlung
  material: z.array(z.object({ ...line, ref: z.string().max(60).nullable(), quantity: amount, cost: amount, price: amount })).max(300),
  crew: z.array(z.object({ ...line, ref: z.string().max(60).nullable(), quantity: amount, cost: amount, price: amount })).max(100),
  extras: z.array(z.object({ ...line, cost: amount, price: amount })).max(100),
});
export type PackageData = z.infer<typeof packageSchema>;

export const emptyPackage = ({ general: g }: Defaults): PackageData => ({
  days: 1, setupDays: 1, setupPct: 100, nights: 1, mealPerDay: g.mealPerDay, hotelPerNight: g.hotelPerNight, km: 0, vehicles: 1, kmCost: g.kmVan, tolls: 0,
  travelMarkupPct: g.travelMarkupPct, discountPct: 0, overheadPct: g.overheadPct, profitPct: g.minProfitPct, price: null, material: [], crew: [], extras: [],
});

/** Ganzes Paket: Kosten und Einzelpreise je Block, Empfehlung und was beim gewählten Preis übrig bleibt. */
export function packageCalc(d: PackageData, scale: string) {
  const factor = rentFactor(d.days, scale);
  const crewDays = d.days + (d.setupDays * d.setupPct) / 100;
  const persons = d.crew.reduce((n, c) => n + c.quantity, 0);
  const sum = <T,>(list: T[], f: (x: T) => number) => list.reduce((n, x) => n + f(x), 0);
  const drive = 2 * d.km * d.kmCost * d.vehicles + d.tolls;
  const meals = persons * (d.days + d.setupDays) * d.mealPerDay;
  const hotel = persons * d.nights * d.hotelPerNight;
  const markup = 1 + d.travelMarkupPct / 100;
  const blocks = [
    { key: "material", label: "Technik", cost: sum(d.material, (m) => m.quantity * m.cost) * d.days, price: sum(d.material, (m) => m.quantity * m.price) * factor },
    { key: "crew", label: "Personal", cost: sum(d.crew, (c) => c.quantity * c.cost) * crewDays, price: sum(d.crew, (c) => c.quantity * c.price) * crewDays },
    { key: "drive", label: "Fahrt", cost: drive, price: drive * markup },
    { key: "meals", label: "Verpflegung", cost: meals, price: meals * markup },
    { key: "hotel", label: "Übernachtung", cost: hotel, price: hotel * markup },
    { key: "extras", label: "Sonstiges", cost: sum(d.extras, (x) => x.cost), price: sum(d.extras, (x) => x.price) },
  ];
  const cost = sum(blocks, (b) => b.cost);
  const single = sum(blocks, (b) => b.price);
  const discount = (blocks[0].price * d.discountPct) / 100;
  const overhead = (cost * d.overheadPct) / 100;
  const floor = (cost + overhead) * (1 + d.profitPct / 100);
  const best = Math.max(single - discount, floor);
  const suggested = best > 0 ? roundUp(best) : 0;
  const price = d.price ?? suggested;
  const profit = price - cost - overhead;
  return { blocks, factor, crewDays, persons, cost, single, discount, overhead, floor, floorWins: floor > single - discount + 0.005, suggested, price, contribution: price - cost, profit, marginPct: price > 0 ? (profit / price) * 100 : 0, perDay: factor > 0 ? price / factor : price };
}
