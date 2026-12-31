import "server-only";
import { cache } from "react";
import { prisma } from "./db";
import { loadBookingTexts } from "./bookingTextsDb";
import { BOOKING_TEXTS } from "./bookingTexts";
import { withHomepage } from "./homepageTemplate";
import { cleanDesign, defaultDesign, type Design } from "./design";

export const DESIGN_KEYS = { draft: "gestaltung.entwurf", live: "gestaltung.live", before: "gestaltung.vorher" } as const;

/** rev zählt jede Speicherung, damit zwei Personen sich nicht gegenseitig überschreiben. */
export type Stored<T = Design> = { rev: number; by: string; at: string; design: T };

const START_TEXTS = { kicker: "start_oberzeile", title: "start_titel", text: "start_text" } as const;

/** Solange nichts veröffentlicht wurde, gilt die Homepage-Vorlage. */
export async function baseDesign() {
  const t = await loadBookingTexts();
  const own = Object.fromEntries((["kicker", "title", "text"] as const).flatMap((k) => (t[START_TEXTS[k]] !== BOOKING_TEXTS[START_TEXTS[k]].def ? [[k, t[START_TEXTS[k]]]] : [])));
  return withHomepage(defaultDesign({ kicker: t.start_oberzeile, title: t.start_titel, text: t.start_text }), own);
}

export function parseStored<T>(value: string | undefined, clean: (raw: unknown) => T): Stored<T> | null {
  if (!value) return null;
  try {
    const s = JSON.parse(value);
    return { rev: Number(s.rev) || 0, by: String(s.by ?? ""), at: String(s.at ?? ""), design: clean(s.design) };
  } catch {
    return null;
  }
}

export async function loadStored() {
  const [base, rows] = await Promise.all([baseDesign(), prisma.setting.findMany({ where: { key: { in: Object.values(DESIGN_KEYS) } } })]);
  const get = (key: string) => parseStored(rows.find((r) => r.key === key)?.value, (raw) => cleanDesign(raw, base));
  return { base, draft: get(DESIGN_KEYS.draft), live: get(DESIGN_KEYS.live), before: get(DESIGN_KEYS.before) };
}

/** Veröffentlichte Gestaltung für die Kundenseiten. */
export const loadDesign = cache(async (): Promise<Design> => {
  const [base, row] = await Promise.all([baseDesign(), prisma.setting.findUnique({ where: { key: DESIGN_KEYS.live } })]);
  return parseStored(row?.value, (raw) => cleanDesign(raw, base))?.design ?? base;
});

/** Schreibt nur, wenn seit dem Laden niemand anderes gespeichert hat. */
export async function writeStored(key: string, value: Stored<unknown>, baseRev: number): Promise<boolean> {
  const old = await prisma.setting.findUnique({ where: { key } });
  if ((parseStored(old?.value, (raw) => raw)?.rev ?? 0) !== baseRev) return false;
  const json = JSON.stringify(value);
  if (!old) return (await prisma.setting.createMany({ data: [{ key, value: json }], skipDuplicates: true })).count === 1;
  return (await prisma.setting.updateMany({ where: { key, value: old.value }, data: { value: json } })).count === 1;
}
