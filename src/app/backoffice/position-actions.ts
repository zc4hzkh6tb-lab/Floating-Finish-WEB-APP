"use server";

import { gate, queueApproval } from "@/lib/gate";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireBackoffice } from "@/lib/auth";
import { DUMMY_NUMBER } from "@/lib/articles";
import { POS_KINDS, signedPrice, type Pos, type PosKind } from "@/lib/positions";
import { rentFactor } from "@/lib/pricing";
import { getSettings } from "@/lib/settings";
import { inFixedUnit } from "@/lib/sets";
import type { Prisma } from "@prisma/client";
import { moveAutoGear } from "@/lib/gear";
import { devicePicker } from "@/lib/placeholders";
import { availabilityFor } from "@/lib/stock";
import { jobFunding } from "@/lib/fundingDb";

export type NewPos = { kind: string; articleId?: string; name?: string; quantity?: number; unitPrice?: number; description?: string; unit?: string; days?: number; includedQty?: number; fromSiteId?: string | null };

async function list(bookingId: string): Promise<Pos[]> {
  revalidatePath(`/backoffice/anfragen/${bookingId}`);
  return prisma.jobPosition.findMany({ where: { bookingId }, orderBy: { sortOrder: "asc" } });
}
async function log(bookingId: string, text: string) {
  const u = await requireBackoffice();
  await prisma.bookingEvent.create({ data: { bookingId, text, actor: u.name } });
}

/** Positionen, die Teil einer festen Einheit sind. Sie gehören zur Einheit und lassen sich nicht einzeln ändern, verschieben oder löschen. */
async function lockedPositions(bookingId: string) {
  const rows = await prisma.jobPosition.findMany({ where: { bookingId }, orderBy: { sortOrder: "asc" }, select: { id: true, parentId: true, bundleChild: true, articleId: true, article: { select: { isBundle: true, bundleFixed: true } } } });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const fixed = new Set(rows.filter((r) => r.article?.isBundle && r.article.bundleFixed).map((r) => r.articleId!));
  return new Map(rows.filter((r) => inFixedUnit(r, byId, (id) => fixed.has(id))).map((r) => [r.id, r.parentId]));
}

async function build(bookingId: string, items: NewPos[], resolve = true) {
  const [dayCountRaw, settings, booking] = await Promise.all([
    prisma.bookingDay.count({ where: { bookingId } }),
    getSettings(),
    prisma.bookingRequest.findUnique({ where: { id: bookingId }, select: { team: { select: { siteId: true } }, organizerRef: { select: { discount: true } } } }),
  ]);
  const dayCount = Math.max(1, dayCountRaw);
  // Mietfaktor aus der Staffel (z. B. 2 Tage = 1,5) und Kundenrabatt als Vorschlag
  const factor = rentFactor(dayCount, settings.miet_staffel);
  const custDiscount = booking?.organizerRef?.discount ?? 0;
  const arts = await prisma.article.findMany({
    where: { OR: [{ id: { in: items.map((i) => i.articleId).filter(Boolean) as string[] } }, { isBundle: true }] },
    include: { bundleItems: { orderBy: { sortOrder: "asc" }, include: { article: true } } },
  });
  const artById = new Map(arts.map((a) => [a.id, a]));
  // Platzhalter (z. B. Kamera) durch Geräte vom Standort des Teams ersetzen; was dort fehlt, bleibt als Platzhalter offen
  const placeholderOf = new Map<NewPos, string>();
  if (resolve && items.some((i) => i.articleId && artById.get(i.articleId)?.placeholder)) {
    const pick = await devicePicker(bookingId);
    const split: NewPos[] = [];
    for (const i of items) {
      const ph = i.kind === "ARTICLE" && i.articleId ? artById.get(i.articleId) : undefined;
      if (!ph?.placeholder) { split.push(i); continue; }
      let included = i.includedQty ?? 0;
      for (const t of pick(ph.id, i.quantity ?? 1)) {
        const inc = Math.min(included, t.quantity);
        included -= inc;
        const part: NewPos = { ...i, articleId: t.articleId, quantity: t.quantity, includedQty: inc, unitPrice: i.unitPrice ?? ph.rentalPrice ?? undefined };
        if (t.articleId !== ph.id) placeholderOf.set(part, ph.id);
        split.push(part);
      }
    }
    const added = split.map((i) => i.articleId).filter((id): id is string => !!id && !artById.has(id));
    for (const a of await prisma.article.findMany({ where: { id: { in: added } }, include: { bundleItems: { orderBy: { sortOrder: "asc" }, include: { article: true } } } })) artById.set(a.id, a);
    items = split;
  }
  type Row = { fromSiteId: string | null; placeholderId?: string | null; kind: PosKind; articleId: string | null; number: string | null; name: string; description: string | null; quantity: number; unit: string; days: number; unitPrice: number; bundleChild: boolean; includedQty: number; discount?: number; children: Row[] };
  // Bestandteile eines Sets als Unterpositionen, auch Sets im Set (Preis steckt im Set)
  const parts = (bundleId: string, quantity: number, included: number, days: number, fromSiteId: string | null, path: string[]): Row[] => {
    const set = artById.get(bundleId);
    if (!set?.isBundle || path.includes(bundleId)) return [];
    return set.bundleItems.map((bi) => ({ kind: "ARTICLE", fromSiteId, articleId: bi.articleId, number: bi.article.number, name: bi.article.name, description: null, quantity: bi.quantity * quantity, unit: bi.article.unit, days, unitPrice: 0, bundleChild: true, includedQty: included * bi.quantity, children: parts(bi.articleId, bi.quantity * quantity, included * bi.quantity, days, fromSiteId, [...path, bundleId]) }));
  };
  return items
    .map((i): Row | null => {
      const kind = (i.kind in POS_KINDS ? i.kind : "RENT_FREE") as PosKind;
      const def = POS_KINDS[kind];
      const a = i.articleId ? artById.get(i.articleId) : undefined;
      if (kind === "ARTICLE" && !a) return null;
      const quantity = i.quantity ?? (def.priced ? 1 : 0);
      const days = i.days ?? (def.rent ? factor : 1);
      const fromSiteId = a && i.fromSiteId && i.fromSiteId !== booking?.team?.siteId ? i.fromSiteId : null;
      return {
        kind,
        fromSiteId,
        articleId: a?.id ?? null,
        placeholderId: placeholderOf.get(i) ?? null,
        number: a?.number ?? (def.priced ? DUMMY_NUMBER : null),
        name: i.name ?? a?.name ?? def.label,
        description: i.description ?? null,
        quantity,
        unit: i.unit ?? a?.unit ?? (def.rent ? "Stk" : kind === "SERVICE" ? "Std" : "Stk"),
        days,
        unitPrice: signedPrice(kind, i.unitPrice ?? (a ? (a.rentalPrice ?? 0) : 0)),
        bundleChild: false,
        includedQty: i.includedQty ?? 0,
        discount: def.priced && kind !== "FUNDING" && custDiscount > 0 ? custDiscount : 0,
        children: a ? parts(a.id, quantity, i.includedQty ?? 0, days, fromSiteId, []) : [],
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
    const same = cur.find((p) => p.articleId === rows[0].articleId && p.kind === "ARTICLE" && !p.parentId && p.placeholderId === (rows[0].placeholderId ?? null) && !(p.hidden && p.unitPrice === 0) && p.fromSiteId === rows[0].fromSiteId);
    if (same) {
      await prisma.jobPosition.update({ where: { id: same.id }, data: { quantity: same.quantity + rows[0].quantity } });
      await moveAutoGear(bookingId);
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
  type Rows = typeof rows;
  const size = (list: Rows): number => list.reduce((s, r) => s + 1 + size(r.children), 0);
  const step = (hi - lo) / (size(rows) + 1);
  let n = 0;
  const create = async (list: Rows, under: string | null) => {
    for (const { children, ...data } of list) {
      const created = await prisma.jobPosition.create({ data: { ...data, bookingId, parentId: under, sortOrder: lo + step * ++n } });
      await create(children, created.id);
    }
  };
  await create(rows, parent);
  await moveAutoGear(bookingId);
  return list(bookingId);
}

export async function updatePosition(bookingId: string, id: string, patch: Partial<Pick<Pos, "name" | "description" | "quantity" | "unit" | "days" | "unitPrice" | "rentIn" | "number" | "discount" | "hidden" | "includedQty" | "costPrice">>) {
  await gate("jobs", "position.updatePosition", "Position ändern", bookingId, id, patch);
  await requireBackoffice();
  const data: Record<string, unknown> = {};
  for (const k of ["name", "description", "unit", "number"] as const) if (typeof patch[k] === "string") data[k] = patch[k];
  for (const k of ["quantity", "days", "unitPrice", "discount", "includedQty", "costPrice"] as const) if (typeof patch[k] === "number" && Number.isFinite(patch[k])) data[k] = patch[k];
  if (typeof data.unitPrice === "number" && data.unitPrice > 0) {
    const pos = await prisma.jobPosition.findFirst({ where: { id, bookingId }, select: { kind: true } });
    if (pos) data.unitPrice = signedPrice(pos.kind, data.unitPrice);
  }
  if (typeof patch.rentIn === "boolean") data.rentIn = patch.rentIn;
  if (typeof patch.hidden === "boolean") data.hidden = patch.hidden;
  if (typeof data.discount === "number") data.discount = Math.min(100, Math.max(0, data.discount as number));
  // Rabatt über der Grenze (Einstellungen) braucht die Freigabe durch den Admin
  if (typeof data.discount === "number" && (data.discount as number) > (parseFloat((await getSettings()).rabatt_freigabe) || 100)) {
    const pos = await prisma.jobPosition.findFirst({ where: { id, bookingId }, select: { name: true } });
    if (await queueApproval("angebote", "position.updatePosition", `Rabatt ${data.discount} % auf „${pos?.name ?? "Position"}“`, bookingId, id, { discount: data.discount })) delete data.discount;
  }
  // Teile einer festen Einheit folgen der Einheit
  if (("quantity" in data || "rentIn" in data || "includedQty" in data) && (await lockedPositions(bookingId)).has(id)) for (const k of ["quantity", "rentIn", "includedQty"]) delete data[k];
  if (typeof data.quantity === "number") {
    // Set-Menge geändert: Bestandteile mitziehen, auch in Sets im Set
    const rows = await prisma.jobPosition.findMany({ where: { bookingId }, orderBy: { sortOrder: "asc" }, select: { id: true, parentId: true, bundleChild: true, quantity: true } });
    const old = rows.find((r) => r.id === id);
    if (old && old.quantity > 0) {
      const f = data.quantity / old.quantity;
      const inSet = new Set([id]);
      const parts: typeof rows = [];
      for (let found = true; found; ) {
        found = false;
        for (const r of rows) if (r.bundleChild && r.parentId && inSet.has(r.parentId) && !inSet.has(r.id)) { inSet.add(r.id); parts.push(r); found = true; }
      }
      await prisma.$transaction(parts.map((c) => prisma.jobPosition.update({ where: { id: c.id }, data: { quantity: Math.round(c.quantity * f * 100) / 100 } })));
    }
  }
  await prisma.jobPosition.updateMany({ where: { id, bookingId }, data });
  return list(bookingId);
}

export async function deletePositions(bookingId: string, ids: string[]) {
  await gate("jobs", "position.deletePositions", "Positionen löschen", bookingId, ids);
  await requireBackoffice();
  // Teile einer festen Einheit verschwinden nur zusammen mit der Einheit
  const locked = await lockedPositions(bookingId);
  await prisma.jobPosition.deleteMany({ where: { bookingId, id: { in: ids.filter((id) => !locked.has(id)) } } });
  return list(bookingId);
}

/** Reihenfolge und Einrückung speichern (Liste aller Zeilen mit ihrem Elternteil). */
export async function saveTree(bookingId: string, tree: { id: string; parentId: string | null }[]) {
  await gate("jobs", "position.saveTree", "Positionen umsortieren/einrücken", bookingId, tree);
  await requireBackoffice();
  // Teile einer festen Einheit bleiben direkt unter ihrer Einheit
  const locked = await lockedPositions(bookingId);
  if (locked.size) {
    const next: typeof tree = [];
    const put = (t: (typeof tree)[number]) => {
      next.push(t);
      for (const [id, parentId] of locked) if (parentId === t.id) put({ id, parentId });
    };
    tree.filter((t) => !locked.has(t.id)).forEach(put);
    tree = next;
  }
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
  items.push(...(await jobFunding(bookingId)).lines.map(fundingLine));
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

const fundingLine = (x: { name: string; description: string; amount: number }): NewPos => ({ kind: "FUNDING", name: x.name, description: x.description, quantity: 1, unit: "pauschal", unitPrice: x.amount });

/** Subventionen nach den Einstellungen in den Job übernehmen oder an geänderte Tage, Serien und Pakete anpassen. Von Hand eingetragene Zuschüsse bleiben. */
export async function applyFunding(f: FormData) {
  await gate("jobs", "position.applyFunding", "Subvention in Positionen übernehmen", f);
  await requireBackoffice();
  const bookingId = String(f.get("bookingId") ?? "");
  const x = await jobFunding(bookingId);
  const rows = await prisma.jobPosition.findMany({ where: { bookingId }, orderBy: { sortOrder: "asc" }, select: { id: true, kind: true, name: true } });
  if (!rows.length) return;
  const old = new Set(rows.filter((r) => r.kind === "FUNDING" && x.names.includes(r.name)).map((r) => r.id));
  const lastOld = rows.findLastIndex((r) => old.has(r.id));
  // An derselben Stelle ersetzen, sonst vor die erste Zwischensumme
  const before = lastOld >= 0 ? rows[lastOld + 1] : rows.find((r) => r.kind === "SUBTOTAL");
  await prisma.jobPosition.deleteMany({ where: { id: { in: [...old] } } });
  if (x.lines.length) await addPositions(bookingId, x.lines.map(fundingLine), before?.id ?? null);
  await log(bookingId, `Subvention übernommen: ${x.lines.map((l) => `${l.name} ${l.amount.toLocaleString("de-DE", { style: "currency", currency: "EUR" })}`).join(", ") || "keine"}`);
  revalidatePath(`/backoffice/anfragen/${bookingId}`);
}

type Built = Awaited<ReturnType<typeof build>>;
type Priced = { unitPrice: number; article: { rentalPrice: number | null } | null };
/** Von Hand geänderte Preise behalten, sonst gilt der Preis der Geräteart bzw. des neuen Geräts. */
const keepPrice = (row: Priced, ph: { rentalPrice: number | null } | null) => (row.unitPrice !== (ph?.rentalPrice ?? row.article?.rentalPrice ?? 0) ? row.unitPrice : (ph?.rentalPrice ?? undefined));

/** Neue Zeilen direkt hinter eine Position setzen; Rabatt und Druck-Haken werden übernommen. Gibt die erste neue Zeile zurück. */
async function placeAfter(tx: Prisma.TransactionClient, at: { bookingId: string; parentId: string | null; sortOrder: number; discount: number; hidden: boolean }, built: Built, placeholderOf: (r: Built[number]) => string | null) {
  const next = await tx.jobPosition.findFirst({ where: { bookingId: at.bookingId, sortOrder: { gt: at.sortOrder } }, orderBy: { sortOrder: "asc" }, select: { sortOrder: true } });
  const size = (l: Built): number => l.reduce((n, r) => n + 1 + size(r.children), 0);
  const step = ((next?.sortOrder ?? at.sortOrder + 1000) - at.sortOrder) / (size(built) + 1);
  let n = 0;
  const create = async (l: Built, parentId: string | null, top: boolean) => {
    let firstId: string | null = null;
    for (const r of l) {
      const { children, ...data } = r;
      const c = await tx.jobPosition.create({ data: { ...data, discount: top ? at.discount : 0, hidden: at.hidden, placeholderId: top ? placeholderOf(r) : null, bookingId: at.bookingId, parentId, sortOrder: at.sortOrder + step * ++n } });
      firstId ??= c.id;
      await create(children, c.id, false);
    }
    return firstId;
  };
  return create(built, at.parentId, true);
}

/**
 * Fehlendes Material von einem anderen Standort holen: Die Menge wird aus der vorhandenen Position herausgelöst
 * und als eigene Zeile mit Herkunft eingetragen. Ist die Position ein Platzhalter, wird das genannte Gerät eingesetzt.
 */
export async function borrowFromSite(bookingId: string, positionArticleId: string, deviceId: string, siteId: string, quantity: number) {
  await gate("jobs", "position.borrowFromSite", "Material von anderem Lagerort zubuchen", bookingId, positionArticleId, deviceId, siteId, quantity);
  await requireBackoffice();
  const [site, avail, rows] = await Promise.all([
    prisma.site.findUnique({ where: { id: siteId } }),
    availabilityFor(bookingId),
    prisma.jobPosition.findMany({ where: { bookingId, kind: "ARTICLE", articleId: positionArticleId, rentIn: false, bundleChild: false, fromSiteId: null }, orderBy: { sortOrder: "asc" }, include: { article: true, placeholder: true } }),
  ]);
  const row = rows.find((r) => r.quantity >= quantity) ?? rows[0];
  const free = avail.elsewhere.find((s) => s.id === siteId)?.free[deviceId] ?? 0;
  const qty = Math.min(quantity, row?.quantity ?? 0, free);
  if (!site || !row || !(qty > 0)) return list(bookingId);
  const ph = row.article?.placeholder ? row.article : row.placeholder;
  if (deviceId !== positionArticleId && !(ph && avail.levels.devices.get(ph.id)?.includes(deviceId))) return list(bookingId);
  const rest = row.quantity - qty;
  const included = Math.min(row.includedQty, rest);
  const built = await build(bookingId, [{ kind: "ARTICLE", articleId: deviceId, fromSiteId: siteId, quantity: qty, includedQty: row.includedQty - included, days: row.days, description: row.description ?? undefined, unitPrice: keepPrice(row, ph) }], false);
  if (!built.length) return list(bookingId);
  await prisma.$transaction(async (tx) => {
    const newId = await placeAfter(tx, { ...row, sortOrder: await lastOf(tx, row) }, built, () => ph?.id ?? null);
    if (rest > 0) return;
    await tx.jobPosition.updateMany({ where: { parentId: row.id, bundleChild: false }, data: { parentId: newId } });
    await tx.jobPosition.delete({ where: { id: row.id } });
  });
  if (rest > 0) await updatePosition(bookingId, row.id, { quantity: rest, includedQty: included });
  await log(bookingId, `${qty.toLocaleString("de-DE")}× ${built[0].name} von ${site.name} zugebucht`);
  return list(bookingId);
}

/** Reihenfolge-Wert der letzten Unterposition, damit neue Zeilen hinter dem ganzen Block landen. */
async function lastOf(tx: Prisma.TransactionClient, row: { id: string; bookingId: string; sortOrder: number }) {
  const rows = await tx.jobPosition.findMany({ where: { bookingId: row.bookingId, sortOrder: { gt: row.sortOrder } }, orderBy: { sortOrder: "asc" }, select: { id: true, parentId: true, sortOrder: true } });
  const block = new Set([row.id]);
  let last = row.sortOrder;
  for (const r of rows) {
    if (!r.parentId || !block.has(r.parentId)) break;
    block.add(r.id);
    last = r.sortOrder;
  }
  return last;
}

/**
 * Geräte an den Standort des Teams anpassen: Positionen, die für einen Platzhalter stehen, werden mit Geräten von dort neu besetzt.
 * Fest gewählte Artikel, Material anderer Standorte, Zumiete und Jobs, die schon gepackt werden, bleiben unverändert.
 */
export async function matchTeamDevices(bookingId: string) {
  await gate("jobs", "position.matchTeamDevices", "Geräte an das Team anpassen", bookingId);
  await requireBackoffice();
  if (await prisma.scanEvent.count({ where: { bookingId } })) return list(bookingId);
  // Was bisher von anderswo kam und nun beim eigenen Team liegt, ist kein Zubuchen mehr
  const own = await prisma.bookingRequest.findUnique({ where: { id: bookingId }, select: { team: { select: { siteId: true } } } });
  if (own?.team?.siteId) await prisma.jobPosition.updateMany({ where: { bookingId, fromSiteId: own.team.siteId }, data: { fromSiteId: null } });
  const rows = await prisma.jobPosition.findMany({ where: { bookingId, kind: "ARTICLE", rentIn: false, bundleChild: false, packed: false, fromSiteId: null, OR: [{ placeholderId: { not: null } }, { article: { placeholder: true, crewPositionId: null } }] }, orderBy: { sortOrder: "asc" }, include: { article: true, placeholder: true } });
  // Gleiche Geräteart mit gleichen Bedingungen zusammen besetzen
  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    const key = JSON.stringify([r.placeholderId ?? r.articleId, r.parentId, r.days, r.discount, r.hidden, r.description]);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const pick = await devicePicker(bookingId, rows.map((r) => r.id));
  const changes: string[] = [];
  for (const group of groups.values()) {
    const first = group[0];
    const ph = first.placeholder ?? first.article!;
    const total = group.reduce((n, r) => n + r.quantity, 0);
    const picked = pick(ph.id, total, group.map((r) => r.articleId!));
    const sum = (list: { articleId: string | null; quantity: number }[]) => JSON.stringify([...list.reduce((m, x) => m.set(x.articleId, (m.get(x.articleId) ?? 0) + x.quantity), new Map<string | null, number>())].sort());
    if (sum(group) === sum(picked)) continue;
    let included = group.reduce((n, r) => n + r.includedQty, 0);
    const items = picked.map((t): NewPos => {
      const inc = Math.min(included, t.quantity);
      included -= inc;
      return { kind: "ARTICLE", articleId: t.articleId, quantity: t.quantity, includedQty: inc, days: first.days, description: first.description ?? undefined, unitPrice: keepPrice(first, ph) };
    });
    const built = await build(bookingId, items, false);
    const ids = group.map((r) => r.id);
    await prisma.$transaction(async (tx) => {
      const newId = await placeAfter(tx, first, built, (r) => (r.articleId === ph.id ? null : ph.id));
      // Von Hand angelegte Unterpositionen wandern mit
      await tx.jobPosition.updateMany({ where: { parentId: { in: ids }, bundleChild: false }, data: { parentId: newId } });
      await tx.jobPosition.deleteMany({ where: { id: { in: ids } } });
    });
    changes.push(`${ph.name}: ${built.map((r) => `${r.quantity.toLocaleString("de-DE")}× ${r.articleId === ph.id ? "noch offen" : r.name}`).join(", ")}`);
  }
  if (changes.length) await log(bookingId, `Geräte an das Team angepasst. ${changes.join("; ")}`);
  return list(bookingId);
}
