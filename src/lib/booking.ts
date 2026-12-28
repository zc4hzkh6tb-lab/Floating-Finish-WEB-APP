import { z } from "zod";
import { MAX_CONTACTS, billingFields, emailField, extraContactSchema, phoneField } from "./contacts";
import { fill, type BookingTexts } from "./bookingTexts";

export const LED_PLAYOUT = {
  NONE: "Keine Bespielung",
  STREAM: "Bespielung mit Stream",
  STREAM_ADS: "Stream und eigene Werbung",
  OWN_MIX: "Eigene Mischung",
} as const;
export type LedPlayout = keyof typeof LED_PLAYOUT;

// Welche Bespielung welches Add-on vorauswählt
export const LED_PLAYOUT_ADDON: Record<LedPlayout, string | null> = {
  NONE: null,
  STREAM: "LED_STREAM",
  STREAM_ADS: "LED_STREAM_ADS",
  OWN_MIX: "LED_OWN_MIX",
};

// Wer die LED-Wand stellt
export const LED_SOURCE = { VON_UNS: "von uns", KUNDE: "vom Kunden", KEINE: "keine LED-Wand" } as const;
export type LedSource = keyof typeof LED_SOURCE;

export const LED_PLACEMENTS = {
  START: "Start",
  ZIEL: "Ziel",
  SEITE_LI: "Seitlich links",
  SEITE_RE: "Seitlich rechts",
  ENDE_LI: "Am Ende links",
  ENDE_RE: "Am Ende rechts",
} as const;
export type LedPlacement = keyof typeof LED_PLACEMENTS;

const time = z.string().regex(/^\d{2}:\d{2}$/, "Uhrzeit fehlt");

export const daySchema = z
  .object({
    key: z.string(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Datum fehlt"),
    startTime: time,
    endTime: time,
    note: z.string().optional(),
    seriesCodes: z.array(z.string()).default([]),
  })
  .refine((d) => d.endTime > d.startTime, { message: "Ende muss nach dem Beginn liegen", path: ["endTime"] });

export const eventSchema = z.object({
  organizer: z.string().trim().min(1, "Bitte Veranstalter angeben"),
  contactName: z.string().trim().min(1, "Bitte Ansprechpartner angeben"),
  contactEmail: emailField,
  contactPhone: phoneField,
  ...billingFields,
  extraContacts: z.array(extraContactSchema).max(MAX_CONTACTS, `Höchstens ${MAX_CONTACTS} weitere Kontakte`).default([]),
  eventName: z.string().trim().min(1, "Bitte Namen der VA angeben"),
  eventLocation: z.string().trim().min(1, "Bitte Ort angeben"),
  days: z.array(daySchema).min(1, "Mindestens ein VA-Tag"),
  expectedVisitors: z.coerce.number().int().min(0).optional(),
  classes: z.string().trim().default(""),
  seriesCodes: z.array(z.string()),
  otherSeries: z.string().trim().optional(),
  catering: z.string().trim().optional(),
  accommodation: z.string().trim().optional(),
  internet: z.string().trim().optional(),
  notes: z.string().trim().optional(),
});

export const setupSchema = z.object({
  perspectives: z.coerce.number().int().min(1, "Mindestens 1 Perspektive"),
  speakers: z.coerce.number().int().min(0),
  ledPlayout: z.string().default(""),
  packageCode: z.string().default(""),
  ledWallSource: z.enum(["VON_UNS", "KUNDE", "KEINE"]),
});

export const addonSelectionSchema = z.object({
  code: z.string(),
  dayKeys: z.array(z.string()).min(1, "Mindestens einen Tag wählen"),
});

export const ledWallSchema = z.object({
  count: z.coerce.number().int().min(1, "Mindestens eine Wand"),
  size: z.string().min(1, "Bitte Größe wählen"),
  placements: z.array(z.enum(["START", "ZIEL", "SEITE_LI", "SEITE_RE", "ENDE_LI", "ENDE_RE"])).min(1, "Bitte Platzierung wählen"),
  hasMount: z.boolean(),
  mountInfo: z.string().trim().optional(),
  termsAccepted: z.boolean().default(false),
}).refine((l) => !l.hasMount || l.termsAccepted, { message: "Bitte den Hinweis bestätigen", path: ["termsAccepted"] });

export const bookingSchema = z.object({
  event: eventSchema,
  answers: z.record(z.string(), z.string()).default({}),
  setup: setupSchema,
  addons: z.array(addonSelectionSchema),
  ledWall: ledWallSchema.nullable(),
});

export type BookingInput = z.infer<typeof bookingSchema>;

export type PackageInfo = {
  code: string;
  sortOrder: number;
  customerItems: string[]; // für den Kunden sichtbare Bestandteile der Anlage
  rigText: string | null;
  name: string;
  description: string;
  priceCategory: string;
  maxPerspectives: number | null;
  maxSpeakers: number | null;
  includedCameras: number | null;
  includedAddonCodes: string[];
  excludedAddonCodes: string[];
};

/** Kleinstes Paket, das Perspektiven und Sprecher abdeckt (Pakete sind nach Größe sortiert). */
export function recommendPackage(packages: PackageInfo[], perspectives: number, speakers: number): PackageInfo | undefined {
  return (
    packages.find(
      (p) => (p.maxPerspectives == null || perspectives <= p.maxPerspectives) && (p.maxSpeakers == null || speakers <= p.maxSpeakers),
    ) ?? packages.at(-1)
  );
}

/** Was vor Ort für unsere LED-Wand gebraucht wird. Texte aus „Buchungstexte“, Strom und Ballast aus „LED-Größen“. */
export function ledOnSiteNeeds(
  led: { count: number; size: string; placements: string[]; hasMount: boolean },
  texts: BookingTexts,
  size?: { power: string | null; ballast: string | null } | null,
): string[] {
  const vars = { anzahl: led.count, groesse: led.size, strom: size?.power ?? "", ballast: size?.ballast ?? "" };
  return [
    size?.power ? texts.led_bedarf_strom : texts.led_bedarf_strom_offen,
    led.hasMount ? texts.led_bedarf_eigenes_staenderwerk : size?.ballast ? texts.led_bedarf_ballast : texts.led_bedarf_ballast_offen,
    texts.led_bedarf_flaeche,
    texts.led_bedarf_kabel,
    led.placements.some((p) => p.startsWith("ENDE")) ? texts.led_bedarf_bahnende : "",
  ].filter(Boolean).map((t) => fill(t, vars));
}

/**
 * Kamera-Zähler: gewünschte Perspektiven, davon fest im Paket, Rest dazubuchbar.
 * Gezählt wird je VA-Tag; es gilt der Tag mit den meisten Zusatzkameras.
 */
export function cameraBudget(pkg: PackageInfo | undefined, wanted: number, cameraCodes: Set<string>, addons: { code: string; dayKeys: string[] }[]) {
  const included = pkg ? (pkg.includedCameras ?? pkg.includedAddonCodes.filter((c) => cameraCodes.has(c)).length) : 0;
  const perDay = new Map<string, number>();
  for (const a of addons) if (cameraCodes.has(a.code)) for (const k of a.dayKeys) perDay.set(k, (perDay.get(k) ?? 0) + 1);
  const extra = Math.max(0, ...perDay.values());
  const packageMax = pkg?.maxPerspectives ?? null;
  // Ohne Paket (eigenes Angebot) gibt es keine Obergrenze.
  const limit = pkg ? Math.max(included, packageMax == null ? wanted : Math.min(wanted, packageMax)) : null;
  const total = included + extra;
  return { included, extra, total, limit, packageMax, maxExtra: limit == null ? null : limit - included, over: limit == null ? 0 : Math.max(0, total - limit) };
}

export type RuleInfo = { type: "MIN_PACKAGE" | "CUSTOM_OFFER"; seriesCodes: string[]; matchAll: boolean; packageCode: string | null; message: string };

/**
 * Wertet die Buchungsregeln je Tag aus (days = Serien je Tag). Der aufwendigste Tag bestimmt das Mindestpaket
 * für die ganze Veranstaltung, weil über Nacht nicht umgebaut wird. topDay = dieser Tag, wenn andere Tage weniger brauchen.
 */
export function evaluateRules(rules: RuleInfo[], days: string[][], packages: PackageInfo[]) {
  const onDay = (r: RuleInfo, codes: string[]) => r.seriesCodes.length > 0 && (r.matchAll ? r.seriesCodes.every((c) => codes.includes(c)) : r.seriesCodes.some((c) => codes.includes(c)));
  const hits = rules.filter((r) => days.some((codes) => onDay(r, codes)));
  const need = days.map((codes) => Math.max(-Infinity, ...rules.filter((r) => r.type === "MIN_PACKAGE" && onDay(r, codes)).map((r) => packages.find((p) => p.code === r.packageCode)?.sortOrder ?? -Infinity)));
  const most = Math.max(-Infinity, ...need);
  const topDay = need.some((n) => n < most) ? need.indexOf(most) : null;
  let minSort = -Infinity;
  let minPackage: PackageInfo | undefined;
  for (const r of hits.filter((h) => h.type === "MIN_PACKAGE")) {
    const p = packages.find((x) => x.code === r.packageCode);
    if (p && p.sortOrder > minSort) {
      minSort = p.sortOrder;
      minPackage = p;
    }
  }
  const customOffer = hits.some((h) => h.type === "CUSTOM_OFFER");
  return { hits, topDay, minSort, minPackage, customOffer, messages: hits.map((h) => h.message) };
}
