import "server-only";
import { cache } from "react";
import { prisma } from "./db";
import { loadBookingTexts } from "./bookingTextsDb";
import { cleanDesign, defaultDesign, type Design } from "./design";

export const DESIGN_KEYS = { draft: "gestaltung.entwurf", live: "gestaltung.live", before: "gestaltung.vorher" } as const;

/** rev zählt jede Speicherung, damit zwei Personen sich nicht gegenseitig überschreiben. */
export type Stored = { rev: number; by: string; at: string; design: Design };

/** Solange nichts gestaltet wurde, gelten die bisherigen Texte der Startseite. */
export async function baseDesign() {
  const t = await loadBookingTexts();
  return defaultDesign({ kicker: t.start_oberzeile, title: t.start_titel, text: t.start_text });
}

export function parseStored(value: string | undefined, base: Design): Stored | null {
  if (!value) return null;
  try {
    const s = JSON.parse(value);
    return { rev: Number(s.rev) || 0, by: String(s.by ?? ""), at: String(s.at ?? ""), design: cleanDesign(s.design, base) };
  } catch {
    return null;
  }
}

export async function loadStored() {
  const [base, rows] = await Promise.all([baseDesign(), prisma.setting.findMany({ where: { key: { in: Object.values(DESIGN_KEYS) } } })]);
  const get = (key: string) => parseStored(rows.find((r) => r.key === key)?.value, base);
  return { base, draft: get(DESIGN_KEYS.draft), live: get(DESIGN_KEYS.live), before: get(DESIGN_KEYS.before) };
}

/** Veröffentlichte Gestaltung für die Kundenseiten. */
export const loadDesign = cache(async (): Promise<Design> => {
  const [base, row] = await Promise.all([baseDesign(), prisma.setting.findUnique({ where: { key: DESIGN_KEYS.live } })]);
  return parseStored(row?.value, base)?.design ?? base;
});
