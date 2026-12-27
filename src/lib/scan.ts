import "server-only";
import { prisma } from "./db";
import { countedPositions } from "./stock";

export type ScanRow = { articleId: string; name: string; number: string | null; need: number; out: number; back: number; damaged: number; unitsOut: string[]; rentIn: boolean };
export type ScanStatus = { rows: ScanRow[]; extra: ScanRow[]; last: { at: string; text: string; by: string; direction: string }[] };

export const unitLabel = (u: { code: string | null; inventoryNo: string | null; serial: string | null; id: string }) => u.inventoryNo ?? u.code ?? u.serial ?? u.id.slice(-5);
export const unitQr = (u: { code: string | null; id: string }) => u.code ?? `FFU-${u.id}`;
export const articleQr = (a: { barcode: string | null; id: string }) => a.barcode ?? `FFA-${a.id}`;

/** Gescannten Text auflösen: eigener QR (FFU-/FFA-), Gerätecode, Seriennummer, Inventarnummer, Artikel-Barcode oder Artikelnummer. */
export async function resolveCode(raw: string) {
  const code = raw.trim();
  if (!code) return null;
  if (code.startsWith("FFU-")) {
    const u = await prisma.inventoryUnit.findUnique({ where: { id: code.slice(4) }, include: { article: true } });
    if (u) return { article: u.article, unit: u };
  }
  if (code.startsWith("FFA-")) {
    const a = await prisma.article.findUnique({ where: { id: code.slice(4) } });
    if (a) return { article: a, unit: null };
  }
  const u = await prisma.inventoryUnit.findFirst({ where: { OR: [{ code }, { serial: code }, { inventoryNo: code }] }, include: { article: true } });
  if (u) return { article: u.article, unit: u };
  const a = await prisma.article.findFirst({ where: { OR: [{ barcode: code }, { number: code }] } });
  if (a) return { article: a, unit: null };
  return null;
}

/** Stand Packen/Rückgabe eines Jobs: Soll aus den Positionen, Ist aus den Scans. */
export async function scanStatus(bookingId: string): Promise<ScanStatus> {
  const [positions, scans] = await Promise.all([
    prisma.jobPosition.findMany({ where: { bookingId, kind: "ARTICLE", articleId: { not: null }, staffRequestId: null }, include: { article: true }, orderBy: { sortOrder: "asc" } }),
    prisma.scanEvent.findMany({ where: { bookingId }, include: { article: true, unit: true }, orderBy: { at: "asc" } }),
  ]);
  const map = new Map<string, ScanRow>();
  // Lose Sets werden über ihre Teile gepackt, feste Einheiten als Ganzes
  const articles = new Map(positions.flatMap((p) => (p.article ? [[p.article.id, p.article] as const] : [])));
  for (const p of countedPositions(positions, articles)) {
    if (!p.article) continue;
    const r = map.get(p.articleId!) ?? { articleId: p.articleId!, name: p.article.name, number: p.article.number, need: 0, out: 0, back: 0, damaged: 0, unitsOut: [], rentIn: p.rentIn };
    r.need += p.quantity;
    map.set(p.articleId!, r);
  }
  const extra = new Map<string, ScanRow>();
  const unitsOut = new Map<string, Set<string>>();
  for (const s of scans) {
    const r = map.get(s.articleId) ?? extra.get(s.articleId) ?? { articleId: s.articleId, name: s.article.name, number: s.article.number, need: 0, out: 0, back: 0, damaged: 0, unitsOut: [], rentIn: false };
    if (!map.has(s.articleId)) extra.set(s.articleId, r);
    const set = unitsOut.get(s.articleId) ?? new Set<string>();
    if (s.direction === "OUT") { r.out += s.quantity; if (s.unit) set.add(unitLabel(s.unit)); }
    else { r.back += s.quantity; if (s.unit) set.delete(unitLabel(s.unit)); if (s.damaged) r.damaged += s.quantity; }
    unitsOut.set(s.articleId, set);
  }
  for (const r of [...map.values(), ...extra.values()]) r.unitsOut = [...(unitsOut.get(r.articleId) ?? [])];
  const last = scans.slice(-12).reverse().map((s) => ({ at: s.at.toISOString(), by: s.by, direction: s.direction, text: `${s.quantity !== 1 ? `${s.quantity}× ` : ""}${s.article.name}${s.unit ? ` (${unitLabel(s.unit)})` : ""}${s.damaged ? " – beschädigt" : ""}` }));
  return { rows: [...map.values()], extra: [...extra.values()], last };
}

/** Einsatzstunden eines Jobs aus den VA-Tagen (Start–Ende), für die Laufzeit der Geräte. */
export function jobHours(days: { startTime: string; endTime: string }[]) {
  const m = (t: string) => { const [h, mi] = t.split(":").map(Number); return (h || 0) * 60 + (mi || 0); };
  return days.reduce((n, d) => n + Math.max(0, (m(d.endTime) - m(d.startTime)) / 60), 0);
}
