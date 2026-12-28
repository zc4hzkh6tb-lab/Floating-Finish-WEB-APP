"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireBackoffice } from "@/lib/auth";
import { gate, inApproval } from "@/lib/gate";
import { applyGear } from "@/lib/gear";
import { itemsByBundle, setContents, setKind } from "@/lib/sets";
import { stockLevels } from "@/lib/stock";

export type Holding = { articleId: string; userId: string; quantity: number; positionIds: string[]; fromSiteId?: string | null };

/**
 * Material einer Person zuordnen oder ändern (Menge 0 = liegt nicht mehr dort). Lose Sets werden in ihre Teile aufgelöst.
 * Die Menge kommt aus dem noch nicht verteilten Bestand oder von einem Lagerort.
 */
export async function saveHolding(h: Holding): Promise<{ error?: string }> {
  if (!Number.isInteger(h.quantity) || h.quantity < 0) return { error: "Bitte eine ganze Zahl eingeben." };
  const [article, user, roles, site] = await Promise.all([
    prisma.article.findUnique({ where: { id: h.articleId }, select: { id: true, name: true, placeholder: true, isBundle: true, bundleFixed: true } }),
    prisma.user.findUnique({ where: { id: h.userId }, select: { name: true } }),
    prisma.position.findMany({ where: { id: { in: h.positionIds } }, orderBy: { sortOrder: "asc" }, select: { name: true } }),
    h.fromSiteId ? prisma.site.findUnique({ where: { id: h.fromSiteId }, select: { name: true } }) : null,
  ]);
  if (!article || article.placeholder || !user) return { error: "Bitte Artikel und Person auswählen." };
  // Der Admin sieht bei der Genehmigung nur diesen Text, deshalb stehen Rolle und Herkunft mit darin
  const what = h.quantity === 0 ? "zurückgegeben" : `${h.quantity}×, kommt mit als ${roles.map((r) => r.name).join(", ") || "jede Rolle mit Material"}${site ? `, aus ${site.name}` : ""}`;
  await gate("material", "gear.saveHolding", `Material bei Personen, ${article.name} → ${user.name}: ${what}`, h);
  await requireBackoffice();
  const { stock, spread, held, articles } = await stockLevels();
  const loose = setKind(article) === "loose";
  const targets: [string, number][] = loose ? [...setContents(article.id, articles, itemsByBundle(await prisma.bundleItem.findMany()))].map(([id, n]) => [id, Math.ceil(n * h.quantity)]) : [[article.id, h.quantity]];
  const sum = (m?: Map<string, number>) => [...(m?.values() ?? [])].reduce((a, b) => a + b, 0);
  const problems: string[] = [];
  for (const [id, quantity] of targets) {
    const more = quantity - (held.get(id)?.get(h.userId) ?? 0);
    if (more <= 0) continue;
    const free = h.fromSiteId ? (spread.get(id)?.get(h.fromSiteId) ?? 0) : (stock.get(id)?.toSpread ?? 0) - sum(spread.get(id));
    if (more > free) problems.push(`${stock.get(id)?.name}: ${more} gebraucht, ${h.fromSiteId ? "an diesem Lagerort" : "nicht verteilt"} sind ${Math.max(0, free)}`);
  }
  if (problems.length) {
    const error = `${problems.join(". ")}.${h.fromSiteId ? "" : " Wähle den Lagerort, von dem das Material kommt, oder erhöhe den Bestand im Artikel."}`;
    if (inApproval()) throw new Error(error);
    return { error };
  }
  const positions = h.positionIds.map((id) => ({ id }));
  await prisma.$transaction(async (tx) => {
    for (const [articleId, quantity] of targets) {
      const more = quantity - (held.get(articleId)?.get(h.userId) ?? 0);
      if (h.fromSiteId && more > 0) {
        const left = (spread.get(articleId)?.get(h.fromSiteId) ?? 0) - more;
        const where = { articleId_siteId: { articleId, siteId: h.fromSiteId } };
        // Die Zeile bleibt mit 0 nicht stehen; liegt sonst nichts an Lagerorten, gilt der Rest als nicht verteilt
        if (left > 0) await tx.articleStock.update({ where, data: { quantity: left } });
        else await tx.articleStock.delete({ where });
      }
      const where = { articleId_userId: { articleId, userId: h.userId } };
      if (quantity === 0) await tx.personStock.deleteMany({ where: { articleId, userId: h.userId } });
      else await tx.personStock.upsert({ where, update: { quantity, positions: { set: positions } }, create: { articleId, userId: h.userId, quantity, positions: { connect: positions } } });
    }
  });
  revalidatePath("/backoffice", "layout");
  return {};
}

/** Mitgebrachtes Material im Job neu aus der Personalakte übernehmen. */
export async function refreshGear(f: FormData) {
  await gate("jobs", "gear.refreshGear", "Mitgebrachtes Material übernehmen", f);
  const u = await requireBackoffice();
  const sr = await prisma.staffRequest.findUnique({ where: { id: String(f.get("staffRequestId")) }, include: { user: { select: { name: true } } } });
  if (!sr) return;
  const items = await applyGear(sr.id);
  await prisma.bookingEvent.create({ data: { bookingId: sr.bookingId, actor: u.name, text: items.length ? `Material von ${sr.user.name} übernommen: ${items.join(", ")}` : `Material von ${sr.user.name} aus dem Job entfernt` } });
  revalidatePath(`/backoffice/anfragen/${sr.bookingId}`);
}
