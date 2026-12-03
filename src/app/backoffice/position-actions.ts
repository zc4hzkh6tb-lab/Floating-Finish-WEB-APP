"use server";

import { gate } from "@/lib/gate";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireBackoffice } from "@/lib/auth";
import { DUMMY_NUMBER } from "@/lib/articles";
import { POS_KINDS, type Pos, type PosKind } from "@/lib/positions";

export type NewPos = { kind: string; articleId?: string; name?: string; quantity?: number; unitPrice?: number; description?: string; unit?: string; days?: number };

async function list(bookingId: string): Promise<Pos[]> {
  revalidatePath(`/backoffice/anfragen/${bookingId}`);
  return prisma.jobPosition.findMany({ where: { bookingId }, orderBy: { sortOrder: "asc" } });
}
async function log(bookingId: string, text: string) {
  const u = await requireBackoffice();
  await prisma.bookingEvent.create({ data: { bookingId, text, actor: u.name } });
}

async function build(bookingId: string, items: NewPos[]) {
  const dayCount = Math.max(1, await prisma.bookingDay.count({ where: { bookingId } }));
  const arts = await prisma.article.findMany({ where: { id: { in: items.map((i) => i.articleId).filter(Boolean) as string[] } } });
  return items
    .map((i) => {
      const kind = (i.kind in POS_KINDS ? i.kind : "RENT_FREE") as PosKind;
      const def = POS_KINDS[kind];
      const a = arts.find((x) => x.id === i.articleId);
      if (kind === "ARTICLE" && !a) return null;
      return {
        bookingId,
        kind,
        articleId: a?.id ?? null,
        number: a?.number ?? (def.priced ? DUMMY_NUMBER : null),
        name: i.name ?? a?.name ?? def.label,
        description: i.description ?? null,
        quantity: i.quantity ?? (def.priced ? 1 : 0),
        unit: i.unit ?? a?.unit ?? (def.rent ? "Stk" : kind === "SERVICE" ? "Std" : "Stk"),
        days: i.days ?? (def.rent ? dayCount : 1),
        unitPrice: i.unitPrice ?? (a ? (a.rentalPrice ?? 0) : 0),
      };
    })
    .filter((x): x is NonNullable<typeof x> => !!x);
}

/** Positionen einfügen, vor der Position beforeId oder am Ende. Gleicher Artikel ohne Ziel erhöht nur die Menge. */
export async function addPositions(bookingId: string, items: NewPos[], beforeId: string | null) {
  await gate("jobs", "position.addPositions", "Positionen hinzufügen", bookingId, items, beforeId);
  await requireBackoffice();
  const cur = await prisma.jobPosition.findMany({ where: { bookingId }, orderBy: { sortOrder: "asc" } });
  if (!beforeId && items.length === 1 && items[0].articleId) {
    const same = cur.find((p) => p.articleId === items[0].articleId && p.kind === "ARTICLE");
    if (same) {
      await prisma.jobPosition.update({ where: { id: same.id }, data: { quantity: same.quantity + (items[0].quantity ?? 1) } });
      return list(bookingId);
    }
  }
  const rows = await build(bookingId, items);
  const idx = beforeId ? cur.findIndex((p) => p.id === beforeId) : -1;
  const lo = idx > 0 ? cur[idx - 1].sortOrder : idx === 0 ? cur[0].sortOrder - rows.length - 1 : (cur.at(-1)?.sortOrder ?? 0);
  const hi = idx >= 0 ? cur[idx].sortOrder : lo + rows.length + 1;
  const step = (hi - lo) / (rows.length + 1);
  await prisma.jobPosition.createMany({ data: rows.map((r, n) => ({ ...r, sortOrder: lo + step * (n + 1) })) });
  return list(bookingId);
}

export async function updatePosition(bookingId: string, id: string, patch: Partial<Pick<Pos, "name" | "description" | "quantity" | "unit" | "days" | "unitPrice" | "rentIn" | "number">>) {
  await gate("jobs", "position.updatePosition", "Position ändern", bookingId, id, patch);
  await requireBackoffice();
  const data: Record<string, unknown> = {};
  for (const k of ["name", "description", "unit", "number"] as const) if (typeof patch[k] === "string") data[k] = patch[k];
  for (const k of ["quantity", "days", "unitPrice"] as const) if (typeof patch[k] === "number" && Number.isFinite(patch[k])) data[k] = patch[k];
  if (typeof patch.rentIn === "boolean") data.rentIn = patch.rentIn;
  await prisma.jobPosition.updateMany({ where: { id, bookingId }, data });
  return list(bookingId);
}

export async function deletePositions(bookingId: string, ids: string[]) {
  await gate("jobs", "position.deletePositions", "Positionen löschen", bookingId, ids);
  await requireBackoffice();
  await prisma.jobPosition.deleteMany({ where: { bookingId, id: { in: ids } } });
  return list(bookingId);
}

export async function reorderPositions(bookingId: string, ids: string[]) {
  await gate("jobs", "position.reorderPositions", "Positionen umsortieren", bookingId, ids);
  await requireBackoffice();
  await prisma.$transaction(ids.map((id, i) => prisma.jobPosition.updateMany({ where: { id, bookingId }, data: { sortOrder: i + 1 } })));
  return list(bookingId);
}

/** Anfrage importieren: Paket und Add-ons als Pauschalen, dazu das Material aus Anlage und Add-ons als Artikel. */
export async function importRequest(bookingId: string) {
  await gate("jobs", "position.importRequest", "Anfrage in Positionen importieren", bookingId);
  await requireBackoffice();
  const b = await prisma.bookingRequest.findUniqueOrThrow({
    where: { id: bookingId },
    include: {
      days: true,
      ledWall: true,
      package: { include: { rig: { include: { items: true } } } },
      addons: { include: { days: true, addon: { include: { articles: true, category: true } } } },
    },
  });
  const items: NewPos[] = [{ kind: "HEADING", name: "Livestream laut Anfrage" }];
  if (b.package) items.push({ kind: "RENT_FLAT", name: `Livestream-Paket ${b.package.name}`, description: b.package.description ?? undefined, unitPrice: b.package.price ?? 0, unit: "Paket" });
  else items.push({ kind: "RENT_FLAT", name: "Livestream individuell", unit: "Paket" });
  for (const a of b.addons) {
    const qty = a.addon.isLedWall && b.ledWall ? b.ledWall.count : 1;
    items.push({ kind: "RENT_FLAT", name: a.addon.name, description: a.addon.isLedWall && b.ledWall ? `${b.ledWall.count} × ${b.ledWall.size}` : (a.addon.description ?? undefined), quantity: qty, days: a.days.length || 1, unitPrice: a.addon.price ?? 0 });
  }
  items.push({ kind: "SUBTOTAL", name: "Zwischensumme Livestream" });
  const mat = new Map<string, number>();
  for (const i of b.package?.rig?.items ?? []) mat.set(i.articleId, (mat.get(i.articleId) ?? 0) + i.quantity);
  for (const a of b.addons) for (const i of a.addon.articles) mat.set(i.articleId, (mat.get(i.articleId) ?? 0) + i.quantity);
  if (mat.size) {
    items.push({ kind: "HEADING", name: "Material (intern, aus Anlage und Add-ons)" });
    for (const [articleId, quantity] of mat) items.push({ kind: "ARTICLE", articleId, quantity, unitPrice: 0 });
  }
  const res = await addPositions(bookingId, items, null);
  await log(bookingId, `Anfrage in Positionen importiert (${items.length} Zeilen)`);
  return res;
}
