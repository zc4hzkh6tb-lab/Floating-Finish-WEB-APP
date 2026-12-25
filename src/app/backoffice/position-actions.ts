"use server";

import { gate, queueApproval } from "@/lib/gate";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireBackoffice } from "@/lib/auth";
import { DUMMY_NUMBER } from "@/lib/articles";
import { POS_KINDS, type Pos, type PosKind } from "@/lib/positions";
import { rentFactor } from "@/lib/pricing";
import { getSettings } from "@/lib/settings";

export type NewPos = { kind: string; articleId?: string; name?: string; quantity?: number; unitPrice?: number; description?: string; unit?: string; days?: number; includedQty?: number };

async function list(bookingId: string): Promise<Pos[]> {
  revalidatePath(`/backoffice/anfragen/${bookingId}`);
  return prisma.jobPosition.findMany({ where: { bookingId }, orderBy: { sortOrder: "asc" } });
}
async function log(bookingId: string, text: string) {
  const u = await requireBackoffice();
  await prisma.bookingEvent.create({ data: { bookingId, text, actor: u.name } });
}

async function build(bookingId: string, items: NewPos[]) {
  const [dayCountRaw, settings, booking] = await Promise.all([
    prisma.bookingDay.count({ where: { bookingId } }),
    getSettings(),
    prisma.bookingRequest.findUnique({ where: { id: bookingId }, select: { organizerRef: { select: { discount: true } } } }),
  ]);
  const dayCount = Math.max(1, dayCountRaw);
  // Mietfaktor aus der Staffel (z. B. 2 Tage = 1,5) und Kundenrabatt als Vorschlag
  const factor = rentFactor(dayCount, settings.miet_staffel);
  const custDiscount = booking?.organizerRef?.discount ?? 0;
  const arts = await prisma.article.findMany({
    where: { id: { in: items.map((i) => i.articleId).filter(Boolean) as string[] } },
    include: { bundleItems: { orderBy: { sortOrder: "asc" }, include: { article: true } } },
  });
  type Row = { kind: PosKind; articleId: string | null; number: string | null; name: string; description: string | null; quantity: number; unit: string; days: number; unitPrice: number; bundleChild: boolean; includedQty: number; discount?: number; children: Row[] };
  return items
    .map((i): Row | null => {
      const kind = (i.kind in POS_KINDS ? i.kind : "RENT_FREE") as PosKind;
      const def = POS_KINDS[kind];
      const a = arts.find((x) => x.id === i.articleId);
      if (kind === "ARTICLE" && !a) return null;
      const quantity = i.quantity ?? (def.priced ? 1 : 0);
      const days = i.days ?? (def.rent ? factor : 1);
      return {
        kind,
        articleId: a?.id ?? null,
        number: a?.number ?? (def.priced ? DUMMY_NUMBER : null),
        name: i.name ?? a?.name ?? def.label,
        description: i.description ?? null,
        quantity,
        unit: i.unit ?? a?.unit ?? (def.rent ? "Stk" : kind === "SERVICE" ? "Std" : "Stk"),
        days,
        unitPrice: i.unitPrice ?? (a ? (a.rentalPrice ?? 0) : 0),
        bundleChild: false,
        includedQty: i.includedQty ?? 0,
        discount: def.priced && custDiscount > 0 ? custDiscount : 0,
        // Bundle: Bestandteile als Unterpositionen (Preis steckt im Bundle)
        children: a?.isBundle
          ? a.bundleItems.map((bi) => ({ kind: "ARTICLE" as PosKind, articleId: bi.articleId, number: bi.article.number, name: bi.article.name, description: null, quantity: bi.quantity * quantity, unit: bi.article.unit, days, unitPrice: 0, bundleChild: true, includedQty: (i.includedQty ?? 0) * bi.quantity, children: [] }))
          : [],
      };
    })
    .filter((x): x is Row => !!x);
}

/**
 * Positionen einfügen: vor der Position beforeId (als Geschwister), als letzte Unterposition von parentId, oder am Ende.
 * Gleicher Artikel ohne Ziel erhöht nur die Menge. Bundles bringen ihre Bestandteile als Unterpositionen mit.
 */
export async function addPositions(bookingId: string, items: NewPos[], beforeId: string | null, parentId: string | null = null) {
  await gate("jobs", "position.addPositions", "Positionen hinzufügen", bookingId, items, beforeId, parentId);
  await requireBackoffice();
  const cur = await prisma.jobPosition.findMany({ where: { bookingId }, orderBy: { sortOrder: "asc" } });
  const rows = await build(bookingId, items);
  if (!beforeId && !parentId && rows.length === 1 && rows[0].articleId && !rows[0].children.length) {
    const same = cur.find((p) => p.articleId === rows[0].articleId && p.kind === "ARTICLE" && !p.parentId);
    if (same) {
      await prisma.jobPosition.update({ where: { id: same.id }, data: { quantity: same.quantity + rows[0].quantity } });
      return list(bookingId);
    }
  }
  // Einfügestelle bestimmen
  let parent: string | null = null;
  let lo: number;
  let hi: number;
  if (parentId) {
    parent = parentId;
    const idx = cur.findIndex((p) => p.id === parentId);
    let last = idx;
    const inTree = new Set([parentId]);
    for (let k = idx + 1; k < cur.length && cur[k].parentId && inTree.has(cur[k].parentId!); k++) { inTree.add(cur[k].id); last = k; }
    lo = cur[last]?.sortOrder ?? 0;
    hi = cur[last + 1]?.sortOrder ?? lo + 1000;
  } else if (beforeId) {
    const idx = cur.findIndex((p) => p.id === beforeId);
    parent = cur[idx]?.parentId ?? null;
    lo = idx > 0 ? cur[idx - 1].sortOrder : (cur[0]?.sortOrder ?? 0) - 1000;
    hi = idx >= 0 ? cur[idx].sortOrder : lo + 1000;
  } else {
    lo = cur.at(-1)?.sortOrder ?? 0;
    hi = lo + 1000;
  }
  const flat = rows.flatMap((r) => [r, ...r.children]);
  const step = (hi - lo) / (flat.length + 1);
  let n = 0;
  for (const r of rows) {
    const { children, ...data } = r;
    const created = await prisma.jobPosition.create({ data: { ...data, bookingId, parentId: parent, sortOrder: lo + step * ++n } });
    for (const c of children) {
      const { children: _c, ...cd } = c;
      void _c;
      await prisma.jobPosition.create({ data: { ...cd, bookingId, parentId: created.id, sortOrder: lo + step * ++n } });
    }
  }
  return list(bookingId);
}

export async function updatePosition(bookingId: string, id: string, patch: Partial<Pick<Pos, "name" | "description" | "quantity" | "unit" | "days" | "unitPrice" | "rentIn" | "number" | "discount" | "hidden" | "includedQty" | "costPrice">>) {
  await gate("jobs", "position.updatePosition", "Position ändern", bookingId, id, patch);
  await requireBackoffice();
  const data: Record<string, unknown> = {};
  for (const k of ["name", "description", "unit", "number"] as const) if (typeof patch[k] === "string") data[k] = patch[k];
  for (const k of ["quantity", "days", "unitPrice", "discount", "includedQty", "costPrice"] as const) if (typeof patch[k] === "number" && Number.isFinite(patch[k])) data[k] = patch[k];
  if (typeof patch.rentIn === "boolean") data.rentIn = patch.rentIn;
  if (typeof patch.hidden === "boolean") data.hidden = patch.hidden;
  if (typeof data.discount === "number") data.discount = Math.min(100, Math.max(0, data.discount as number));
  // Rabatt über der Grenze (Einstellungen) braucht die Freigabe durch den Admin
  if (typeof data.discount === "number" && (data.discount as number) > (parseFloat((await getSettings()).rabatt_freigabe) || 100)) {
    const pos = await prisma.jobPosition.findFirst({ where: { id, bookingId }, select: { name: true } });
    if (await queueApproval("angebote", "position.updatePosition", `Rabatt ${data.discount} % auf „${pos?.name ?? "Position"}“`, bookingId, id, { discount: data.discount })) delete data.discount;
  }
  if (typeof data.quantity === "number") {
    // Bundle-Menge geändert: Bestandteile mitziehen
    const old = await prisma.jobPosition.findFirst({ where: { id, bookingId }, include: { children: { where: { bundleChild: true } } } });
    if (old && old.quantity > 0 && old.children.length) {
      const f = (data.quantity as number) / old.quantity;
      await prisma.$transaction(old.children.map((c) => prisma.jobPosition.update({ where: { id: c.id }, data: { quantity: Math.round(c.quantity * f * 100) / 100 } })));
    }
  }
  await prisma.jobPosition.updateMany({ where: { id, bookingId }, data });
  return list(bookingId);
}

export async function deletePositions(bookingId: string, ids: string[]) {
  await gate("jobs", "position.deletePositions", "Positionen löschen", bookingId, ids);
  await requireBackoffice();
  await prisma.jobPosition.deleteMany({ where: { bookingId, id: { in: ids } } });
  return list(bookingId);
}

/** Reihenfolge und Einrückung speichern (Liste aller Zeilen mit ihrem Elternteil). */
export async function saveTree(bookingId: string, tree: { id: string; parentId: string | null }[]) {
  await gate("jobs", "position.saveTree", "Positionen umsortieren/einrücken", bookingId, tree);
  await requireBackoffice();
  const ids = new Set(tree.map((t) => t.id));
  await prisma.$transaction(tree.map((t, i) => prisma.jobPosition.updateMany({ where: { id: t.id, bookingId }, data: { sortOrder: i + 1, parentId: t.parentId && ids.has(t.parentId) && t.parentId !== t.id ? t.parentId : null } })));
  return list(bookingId);
}

export async function reorderPositions(bookingId: string, ids: string[]) {
  await gate("jobs", "position.reorderPositions", "Positionen umsortieren", bookingId, ids);
  await requireBackoffice();
  await prisma.$transaction(ids.map((id, i) => prisma.jobPosition.updateMany({ where: { id, bookingId }, data: { sortOrder: i + 1 } })));
  return list(bookingId);
}

/** Anfrage importieren: Paket und Add-ons als Pauschalen, dazu das Material aus Anlage und Add-ons als Artikel. rigId ersetzt die Anlage des Pakets (Event-Vorlage). */
export async function importRequest(bookingId: string, rigId: string | null = null) {
  await gate("jobs", "position.importRequest", "Anfrage in Positionen importieren", bookingId, rigId);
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
  const rigItems = rigId ? await prisma.rigItem.findMany({ where: { rigId } }) : (b.package?.rig?.items ?? []);
  for (const i of rigItems) mat.set(i.articleId, (mat.get(i.articleId) ?? 0) + i.quantity);
  for (const a of b.addons) for (const i of a.addon.articles) mat.set(i.articleId, (mat.get(i.articleId) ?? 0) + i.quantity);
  if (mat.size) {
    // Anlagenmenge ist im Paket enthalten; Preis kommt aus dem Artikel, berechnet wird nur die Mehrmenge
    items.push({ kind: "HEADING", name: "Material (Anlage und Add-ons)" });
    for (const [articleId, quantity] of mat) items.push({ kind: "ARTICLE", articleId, quantity, includedQty: quantity });
  }
  const res = await addPositions(bookingId, items, null);
  await log(bookingId, `Anfrage in Positionen importiert (${items.length} Zeilen)`);
  return res;
}
