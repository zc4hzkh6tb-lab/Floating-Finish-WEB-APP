// Vorgaben und Subventionen der Verbände (DTTO, ETPC, NTTM …) je Serie, Paketgröße und Tag. Ohne Datenbank, genutzt auf Server und Client.
import { lineSum } from "./labels";

/** first: erster Tag der Serie, next: jeder weitere Tag (null = Hälfte) */
export type FundingAmount = { first: number | null; next: number | null };
export type FundingConfig = {
  /** Mehrere Serien am selben Tag: alle Zuschüsse zusammen oder nur der höchste */
  sameDay: "ALLE" | "HOECHSTE";
  /** HINWEIS: nur „eingerechnet“, BETRAG: Betrag auf Buchungsseite und Dokumenten zeigen */
  show: "HINWEIS" | "BETRAG";
  sizes: { id: string; name: string }[];
  /** Serien-Code → Name des Verbands, Vorgaben für den Kunden (Grafiken, Mindesttechnik …), Schalter und Beträge je Größe */
  series: Record<string, { funder: string; rules: string; funds: boolean; amounts: Record<string, FundingAmount> }>;
  /** Paket-Code → Größe */
  packages: Record<string, string>;
};

export const DEFAULT_FUNDING: FundingConfig = {
  sameDay: "HOECHSTE",
  show: "BETRAG",
  sizes: [{ id: "g1", name: "Kleine Paketgröße" }, { id: "g2", name: "Große Paketgröße" }],
  series: {},
  packages: {},
};

const cent = (n: number) => Math.round(n * 100) / 100;
const amount = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? cent(v) : null);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const entries = (v: unknown) => (v && typeof v === "object" ? Object.entries(v as Record<string, unknown>) : []);

/** Macht aus gespeicherten Einstellungen immer eine vollständige Konfiguration. */
export function cleanFunding(raw: unknown): FundingConfig {
  const d = DEFAULT_FUNDING;
  if (!raw || typeof raw !== "object") return d;
  const r = raw as Record<string, unknown>;
  const given = (Array.isArray(r.sizes) ? r.sizes : []) as { id?: unknown; name?: unknown }[];
  const sizes = d.sizes.map((s) => ({ id: s.id, name: text(given.find((x) => x?.id === s.id)?.name, 60) || s.name }));
  const series: FundingConfig["series"] = {};
  for (const [code, v] of entries(r.series)) {
    const x = (v ?? {}) as { funder?: unknown; rules?: unknown; funds?: unknown; amounts?: Record<string, { first?: unknown; next?: unknown }> };
    series[code] = { funder: text(x.funder, 60) || code, rules: text(x.rules, 2000), funds: x.funds === true, amounts: Object.fromEntries(sizes.map((s) => [s.id, { first: amount(x.amounts?.[s.id]?.first), next: amount(x.amounts?.[s.id]?.next) }])) };
  }
  return {
    sameDay: r.sameDay === "ALLE" ? "ALLE" : "HOECHSTE",
    show: r.show === "HINWEIS" ? "HINWEIS" : "BETRAG",
    sizes,
    series,
    packages: Object.fromEntries(entries(r.packages).filter((e): e is [string, string] => sizes.some((s) => s.id === e[1]))),
  };
}

/** Betrag je weiterem Tag. Ohne eigene Angabe die Hälfte des ersten Tages. */
export const nextDay = (a: FundingAmount) => a.next ?? cent((a.first ?? 0) / 2);

export type FundingResult = { total: number; firstDay: number; parts: { code: string; funder: string; amount: number; days: number[] }[]; rows: { day: number; funder: string; amount: number }[] };
/**
 * Subvention einer Veranstaltung. days = Serien-Codes je Tag in zeitlicher Reihenfolge.
 * Die Staffel zählt je Serie: Ihr erster gefahrener Tag gibt den vollen Betrag, ihre weiteren Tage den kleineren.
 */
export function fundingFor(c: FundingConfig, packageCode: string | null | undefined, days: string[][]): FundingResult {
  const size = packageCode && Object.hasOwn(c.packages, packageCode) ? c.packages[packageCode] : "";
  const parts = new Map<string, FundingResult["parts"][number]>();
  const seen = new Set<string>();
  const rows: FundingResult["rows"] = [];
  let firstDay = 0;
  if (size)
    days.forEach((codes, day) => {
      let list = [...new Set(codes)].flatMap((code) => {
        const a = Object.hasOwn(c.series, code) && c.series[code].funds ? c.series[code].amounts[size] : undefined;
        if (!a?.first) return [];
        const value = seen.has(code) ? nextDay(a) : a.first;
        seen.add(code);
        return [{ code, value }];
      });
      if (c.sameDay === "HOECHSTE" && list.length > 1) list = [list.reduce((best, x) => (x.value > best.value ? x : best))];
      for (const { code, value } of list) {
        if (!value) continue;
        const p = parts.get(code) ?? { code, funder: c.series[code].funder, amount: 0, days: [] };
        p.amount = cent(p.amount + value);
        p.days.push(day);
        rows.push({ day, funder: p.funder, amount: value });
        parts.set(code, p);
        if (day === 0) firstDay = cent(firstDay + value);
      }
    });
  return { total: cent([...parts.values()].reduce((n, p) => n + p.amount, 0)), firstDay, parts: [...parts.values()], rows };
}

/** Zieht die Subvention vom Preistext ab, z. B. „ab 5.000 €“ → „ab 4.000 €“. null, wenn der Text nicht genau einen Betrag enthält. */
export function reducePriceText(price: string, minus: number): string | null {
  const found = [...price.matchAll(/\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?/g)];
  if (found.length !== 1) return null;
  const [raw] = found[0];
  const value = cent(parseFloat(raw.replace(/\./g, "").replace(",", ".")) - minus);
  if (!(value > 0)) return null;
  const digits = Number.isInteger(value) && !raw.includes(",") ? 0 : 2;
  return price.replace(raw, value.toLocaleString("de-DE", { minimumFractionDigits: digits, maximumFractionDigits: digits }));
}

/** Fassung für die Buchungsseite: ohne Beträge von Verbänden, bei denen der Zuschuss ausgeschaltet ist. */
export const publicFunding = (c: FundingConfig): FundingConfig => ({ ...c, series: Object.fromEntries(Object.entries(c.series).map(([k, s]) => [k, s.funds ? s : { ...s, amounts: {} }])) });

/** „DTTO“, „DTTO und ETPC“, „DTTO, ETPC und NTTM“ */
export const listNames = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} und ${names.at(-1)}`);

/** Serien je Tag. Ist an keinem Tag etwas eingetragen (Schnellanfrage, alte Jobs), gelten die Serien der Anfrage für jeden Tag. */
export const seriesPerDay = (days: { seriesCodes: string[] }[], all: string[]) => (days.some((d) => d.seriesCodes.length) ? days.map((d) => d.seriesCodes) : days.map(() => all));

type Line = { kind: string; name: string; description?: string | null; quantity: number; unit: string; unitPrice: number; discount?: number | null; days?: number };
/**
 * Kundendokumente: rechnet Zuschuss-Zeilen in die Leistung darüber ein (sonst in die nächste, die groß genug ist).
 * Die Leistung wird zur Pauschale, damit die Summe auf den Cent stimmt. Passt der Zuschuss nirgends hinein, bleibt seine Zeile stehen.
 */
export function mergeFunding<T extends Line>(lines: T[]): T[] {
  const out = [...lines];
  for (const f of lines.filter((l) => l.kind === "FUNDING")) {
    const at = out.indexOf(f);
    const minus = -lineSum(f);
    const fits = (l: T) => !["HEADING", "SUBTOTAL", "NOTE", "FUNDING"].includes(l.kind) && lineSum(l) >= minus;
    // Das Paket steht als erste Leistung vor dem Zuschuss
    let i = out.findIndex((l, n) => n < at && fits(l));
    if (i < 0) i = out.findIndex(fits);
    if (i < 0) continue;
    const l = out[i];
    out[i] = { ...l, quantity: 1, unit: "pauschal", ...(l.days != null ? { days: 1 } : {}), unitPrice: cent(lineSum(l) - minus), discount: 0, description: [l.description, `${f.name} bereits eingerechnet`].filter(Boolean).join(" · ") };
    out.splice(at, 1);
  }
  return out;
}
