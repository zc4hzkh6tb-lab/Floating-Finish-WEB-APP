import "server-only";
import { cache } from "react";
import { prisma } from "./db";
import { loadDesign, parseStored, type Stored } from "./designDb";
import { cleanDocDesign, defaultDocDesign, type DocDesign, type DocLook } from "./docDesign";
import { getSettings } from "./settings";

export const DOC_DESIGN_KEYS = { draft: "dokumente.entwurf", live: "dokumente.live", before: "dokumente.vorher" } as const;

/** Solange nichts veröffentlicht wurde, gelten die bisherigen Einstellungen (Mappe, Briefpapier, Rechnungstext). */
export const baseDocDesign = cache(async () => {
  const [s, row] = await Promise.all([getSettings(), prisma.setting.findUnique({ where: { key: "mappe" } })]);
  let mappe: unknown = null;
  try {
    mappe = row ? JSON.parse(row.value) : null;
  } catch { /* unlesbar: Vorgaben nehmen */ }
  return defaultDocDesign({ rechnungstext: s.rechnung_text, briefpapier: s.briefpapier_url, mappe });
});

export async function loadStoredDocs() {
  const [base, rows] = await Promise.all([baseDocDesign(), prisma.setting.findMany({ where: { key: { in: Object.values(DOC_DESIGN_KEYS) } } })]);
  const get = (key: string): Stored<DocDesign> | null => parseStored(rows.find((r) => r.key === key)?.value, (raw) => cleanDocDesign(raw, base));
  return { base, draft: get(DOC_DESIGN_KEYS.draft), live: get(DOC_DESIGN_KEYS.live), before: get(DOC_DESIGN_KEYS.before) };
}

/** Veröffentlichte Gestaltung der Dokumente. */
export const loadDocDesign = cache(async (): Promise<DocDesign> => {
  const [base, row] = await Promise.all([baseDocDesign(), prisma.setting.findUnique({ where: { key: DOC_DESIGN_KEYS.live } })]);
  return parseStored(row?.value, (raw) => cleanDocDesign(raw, base))?.design ?? base;
});

/** Alles, was ein Dokument zum Aussehen braucht. Logo, Farbe und Titelbild kommen ohne eigene Angabe aus der Gestaltung der Kundenseiten. */
export const loadDocLook = cache(async (): Promise<DocLook> => {
  const [d, site, s] = await Promise.all([loadDocDesign(), loadDesign(), getSettings()]);
  const hero = site.pages.start.find((b) => b.type === "hero" && !b.hidden)?.data.image;
  return {
    d, siteAccent: site.accent, siteLogo: site.logo, logoText: site.logoText || s.firma_name, hero: typeof hero === "string" ? hero : "",
    company: { name: s.firma_name, address: s.firma_adresse, contact: s.firma_kontakt, bank: s.firma_bank },
  };
});
