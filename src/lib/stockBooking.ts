import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { stockLevels } from "./stock";
import { MAX_UNITS } from "./tracking";

// Alle Änderungen am Bestand laufen hier durch, Article.quantity wird nirgends sonst geschrieben.
type Tx = Prisma.TransactionClient;
export type Booked = { ids: string[]; error?: undefined } | { ids?: undefined; error: string };
const today = () => new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");

/** Gerät, zu dem noch nichts eingetragen ist. Nur solche dürfen beim Wechsel zur Mengenführung wegfallen. */
const BLANK: Prisma.InventoryUnitWhereInput = {
  status: "OK", serial: null, inventoryNo: null, code: null, purchaseDate: null, purchasePrice: null, note: null, hours: 0,
  scans: { none: {} }, damages: { none: {} }, maintenance: { none: {} },
};

export async function syncUnits(tx: Tx, articleId: string) {
  await tx.article.update({ where: { id: articleId }, data: { quantity: await tx.inventoryUnit.count({ where: { articleId } }) } });
}
export async function createBlankUnits(tx: Tx, articleId: string, count: number) {
  if (count > 0) await tx.inventoryUnit.createMany({ data: Array.from({ length: count }, () => ({ articleId })) });
  await syncUnits(tx, articleId);
}

/** Lagerort (ID) oder Person („u:“ und ID) als Felder am Gerät. */
export const placeFields = (place: string) => (place.startsWith("u:") ? { siteId: null, holderId: place.slice(2) } : { siteId: place || null, holderId: null });

/** Stücke ziehen um: Die Verteilung auf Lagerorte und Personen wandert mit, höchstens so viele, wie wirklich da sind. Leer = nicht verteilt. */
export async function movePlace(articleId: string, from: string, to: string, n = 1) {
  if (from === to || n <= 0) return;
  const { stock, spread, held } = await stockLevels();
  const count = (p: string) => (p.startsWith("u:") ? held.get(articleId)?.get(p.slice(2)) : spread.get(articleId)?.get(p)) ?? 0;
  const set = async (p: string, quantity: number) => {
    const userId = p.slice(2);
    if (!p.startsWith("u:")) await prisma.articleStock.upsert({ where: { articleId_siteId: { articleId, siteId: p } }, update: { quantity }, create: { articleId, siteId: p, quantity } });
    else if (quantity > 0) await prisma.personStock.upsert({ where: { articleId_userId: { articleId, userId } }, update: { quantity }, create: { articleId, userId, quantity } });
    else await prisma.personStock.deleteMany({ where: { articleId, userId } });
  };
  const taken = from ? Math.min(n, count(from)) : 0;
  const spare = Math.max(0, (stock.get(articleId)?.toSpread ?? 0) - [...(spread.get(articleId)?.values() ?? [])].reduce((a, b) => a + b, 0));
  if (taken) await set(from, count(from) - taken);
  const add = Math.min(n, spare + taken);
  if (to && add) await set(to, count(to) + add);
}

/** Seriennummern, die es bei diesem Artikel schon gibt. */
export async function takenSerials(articleId: string, serials: string[], exceptId?: string) {
  if (!serials.length) return [];
  return (await prisma.inventoryUnit.findMany({ where: { articleId, serial: { in: serials, mode: "insensitive" }, ...(exceptId ? { NOT: { id: exceptId } } : {}) }, select: { serial: true } })).map((u) => u.serial!);
}

/** Geräte zu einem einzeln geführten Artikel dazunehmen, je Seriennummer eins. Preise netto je Gerät. */
export async function addUnits(i: { articleId: string; count: number; serials?: string[]; purchasePrice?: number | null; purchaseDate?: Date | null; place?: string; note?: string | null }): Promise<Booked> {
  const serials = (i.serials ?? []).map((s) => s.trim()).filter(Boolean);
  const count = Math.max(serials.length, Math.trunc(i.count) || 0);
  if (count < 1) return { error: "Bitte eine Anzahl oder Seriennummern eintragen." };
  if (count > MAX_UNITS) return { error: `Höchstens ${MAX_UNITS} Geräte auf einmal.` };
  const a = await prisma.article.findUnique({ where: { id: i.articleId }, select: { tracking: true } });
  if (a?.tracking !== "EINZEL") return { error: "Dieser Artikel wird als Menge geführt." };
  const seen = new Set<string>();
  const twice = serials.filter((s) => seen.size === seen.add(s.toLowerCase()).size);
  if (twice.length) return { error: `Seriennummer doppelt eingetragen: ${twice.join(", ")}` };
  const taken = await takenSerials(i.articleId, serials);
  if (taken.length) return { error: `Seriennummer gibt es bei diesem Artikel schon: ${taken.join(", ")}` };
  const place = i.place ?? "";
  const units = await prisma.$transaction(async (tx) => {
    const data = { articleId: i.articleId, purchasePrice: i.purchasePrice ?? null, purchaseDate: i.purchaseDate ?? null, note: i.note || null, ...placeFields(place) };
    const made = await tx.inventoryUnit.createManyAndReturn({ data: Array.from({ length: count }, (_, n) => ({ ...data, serial: serials[n] ?? null })), select: { id: true } });
    await syncUnits(tx, i.articleId);
    return made;
  });
  if (place) await movePlace(i.articleId, "", place, count);
  return { ids: units.map((u) => u.id) };
}

/**
 * Mengenartikel buchen. ZUGANG und ABGANG mit positiver Stückzahl, INVENTUR mit dem gezählten Bestand.
 * siteId: an diesem Lagerort dazu oder weg. Ein Abgang geht nur, soweit die Stücke nicht woanders gebunden sind.
 */
export async function bookQuantity(i: { articleId: string; type: "ZUGANG" | "ABGANG" | "INVENTUR"; quantity: number; unitPrice?: number | null; date?: Date | null; siteId?: string | null; note?: string | null; by: string }): Promise<Booked> {
  if (!Number.isInteger(i.quantity) || i.quantity < (i.type === "INVENTUR" ? 0 : 1) || i.quantity > 1_000_000) return { error: "Bitte eine ganze Stückzahl eintragen." };
  const levels = await stockLevels();
  const a = levels.articles.get(i.articleId);
  const s = levels.stock.get(i.articleId);
  if (!a || !s || a.placeholder || (a.isBundle && !a.bundleFixed)) return { error: "Dieser Artikel hat keinen eigenen Bestand." };
  if (a.tracking !== "MENGE") return { error: "Dieser Artikel wird einzeln geführt." };
  const siteId = i.type === "INVENTUR" ? null : i.siteId || null;
  const at = levels.spread.get(i.articleId);
  const diff = i.type === "ZUGANG" ? i.quantity : i.type === "ABGANG" ? -i.quantity : i.quantity - s.total;
  if (diff < 0) {
    const free = s.toSpread - [...(at?.values() ?? [])].reduce((n, q) => n + q, 0);
    if (siteId) {
      const here = at?.get(siteId) ?? 0;
      if (here < -diff) return { error: `An diesem Lagerort liegen nur ${here} Stück.` };
    } else if (free < -diff) {
      const why = [at && "auf Lagerorte verteilt", s.held > 0 && "bei Personen", s.tied > 0 && "in festen Einheiten"].filter(Boolean).join(", ");
      return { error: `Nur ${Math.max(0, free)} von ${s.total} Stück sind frei zum Ausbuchen${why ? `, der Rest ist ${why}` : ""}.${at ? " Bitte den Lagerort angeben, von dem sie weggehen." : ""}` };
    }
  }
  const row = await prisma.$transaction(async (tx) => {
    await tx.article.update({ where: { id: i.articleId }, data: { quantity: { increment: diff } } });
    if (siteId) await tx.articleStock.upsert({ where: { articleId_siteId: { articleId: i.articleId, siteId } }, update: { quantity: { increment: diff } }, create: { articleId: i.articleId, siteId, quantity: diff } });
    return tx.stockMovement.create({ data: { articleId: i.articleId, type: i.type, quantity: diff, unitPrice: i.type === "ZUGANG" ? (i.unitPrice ?? null) : null, date: i.date ?? today(), note: i.note || null, by: i.by } });
  });
  return { ids: [row.id] };
}

/** Prüft, ob ein Artikel auf Mengenführung wechseln darf: nur solange zu keinem Gerät etwas eingetragen ist. */
export async function filledUnits(articleIds: string[]) {
  const rows = await prisma.inventoryUnit.groupBy({ by: ["articleId"], where: { articleId: { in: articleIds }, NOT: BLANK }, _count: true });
  return new Map(rows.map((r) => [r.articleId, r._count]));
}

/** Führung wechseln. total = heutiger Bestand laut stockLevels(). Vorher filledUnits() prüfen. */
export async function changeTracking(tx: Tx, articleId: string, tracking: string, total: number) {
  if (tracking === "EINZEL") {
    await tx.article.update({ where: { id: articleId }, data: { tracking } });
    await createBlankUnits(tx, articleId, total - (await tx.inventoryUnit.count({ where: { articleId, status: { not: "AUSGEMUSTERT" } } })));
    return;
  }
  await tx.inventoryUnit.deleteMany({ where: { articleId, ...BLANK } });
  if (await tx.inventoryUnit.count({ where: { articleId } })) throw new Error("Zu den Geräten ist schon etwas eingetragen.");
  // Ausgemusterte Mengen aus Schadensmeldungen zieht stockLevels() ab, deshalb hier dazurechnen
  const retired = await tx.damageReport.aggregate({ where: { articleId, unitId: null, status: "AUSGEMUSTERT" }, _sum: { quantity: true } });
  await tx.article.update({ where: { id: articleId }, data: { tracking, quantity: total + (retired._sum.quantity ?? 0) } });
}
