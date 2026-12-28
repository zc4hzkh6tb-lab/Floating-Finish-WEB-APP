"use server";

import { gate, inApproval } from "@/lib/gate";
import { articleNumbers, categoryTree, nextArticleNumber } from "@/lib/articles";
import { YEARLY } from "@/lib/articleRows";
import { COL, parseCell, type ColKey, type RowError, type RowInput } from "@/lib/articleTable";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ArticleKind, Prisma, UnitStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { itemsByBundle, setContains, setFlags } from "@/lib/sets";
import { requireBackoffice } from "@/lib/auth";
import { stockLevels } from "@/lib/stock";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const opt = (f: FormData, k: string) => str(f, k) || null;
const num = (f: FormData, k: string) => {
  const v = parseFloat(str(f, k).replace(",", "."));
  return Number.isFinite(v) ? v : null;
};
const int = (f: FormData, k: string, d = 1) => {
  const v = parseInt(str(f, k), 10);
  return Number.isFinite(v) ? v : d;
};
const date = (f: FormData, k: string) => (str(f, k) ? new Date(str(f, k) + "T00:00:00Z") : null);

// ---------- Artikel ----------
export async function saveArticle(f: FormData) {
  await gate("material", "lager.saveArticle", "Artikel speichern", f);
  await requireBackoffice();
  const id = str(f, "id");
  const data = {
    name: str(f, "name"),
    number: opt(f, "number"),
    categoryId: opt(f, "categoryId"),
    kind: (str(f, "kind") || "GERAET") as ArticleKind,
    manufacturer: opt(f, "manufacturer"),
    model: opt(f, "model"),
    internalName: opt(f, "internalName"),
    quantity: int(f, "quantity", 1),
    unit: str(f, "unit") || "Stk",
    storage: opt(f, "storage"),
    barcode: opt(f, "barcode"),
    weightKg: num(f, "weightKg"),
    lengthCm: num(f, "lengthCm"),
    widthCm: num(f, "widthCm"),
    heightCm: num(f, "heightCm"),
    powerW: num(f, "powerW"),
    voltage: opt(f, "voltage"),
    purchasePrice: num(f, "purchasePrice"),
    rentalPrice: num(f, "rentalPrice"),
    salePrice: num(f, "salePrice"),
    customerVisible: f.get("customerVisible") === "on",
    notes: opt(f, "notes"),
    active: id ? f.get("active") === "on" : true,
  };
  if (!data.name) return;
  if (!data.number) data.number = await nextArticleNumber(data.categoryId);
  if (id) await prisma.article.update({ where: { id }, data });
  else {
    const set = setFlags(str(f, "setKind"));
    const a = await prisma.article.create({ data: { ...data, ...set } });
    redirect(`/backoffice/inventar/${a.id}${set.isBundle ? "#set" : ""}`);
  }
  revalidatePath("/backoffice/inventar");
  revalidatePath(`/backoffice/inventar/${id}`);
}

/** Zeilen aus der Artikeltabelle speichern (getippt, eingefügt oder aus CSV). Bei einem Fehler wird nichts gespeichert. */
export async function saveArticleRows(rows: RowInput[]): Promise<{ created: number; updated: number; errors: RowError[] }> {
  // Für die Genehmigung lesbar: welche Artikel, welche Felder
  const names = new Map((await prisma.article.findMany({ where: { id: { in: rows.flatMap((r) => r.id ?? []) } }, select: { id: true, name: true } })).map((a) => [a.id, a.name]));
  const what = rows.slice(0, 8).map((r) => (r.id ? `${names.get(r.id) ?? "?"} (${Object.entries(r.cells).map(([k, v]) => `${COL[k as ColKey]?.label ?? k}: ${v || "leer"}`).join(", ")})` : `neu: ${r.cells.name ?? "?"}`));
  await gate("material", "lager.saveArticleRows", `Artikeltabelle, ${rows.length} Artikel: ${what.join("; ")}${rows.length > 8 ? " …" : ""}`, rows);
  await requireBackoffice();
  const cats = (await categoryTree()).flat;
  const existing = new Map((await prisma.article.findMany({ select: { id: true, number: true, name: true, active: true, isBundle: true, bundleFixed: true } })).map((a) => [a.id, a]));
  const errors: RowError[] = [];
  const numbers = new Map([...existing.values()].filter((a) => a.number).map((a) => [a.number!, a]));

  const parsed = rows.map((r) => {
    const v: Partial<Record<ColKey, string | number | boolean | null>> = {};
    for (const [k, raw] of Object.entries(r.cells) as [ColKey, string][]) {
      if (!(k in COL)) continue;
      const p = parseCell(k, String(raw ?? ""), cats);
      if ("error" in p) errors.push({ key: r.key, col: k, msg: p.error });
      else v[k] = p.value;
    }
    const old = r.id ? existing.get(r.id) : undefined;
    if (r.id && !old) errors.push({ key: r.key, msg: "Artikel wurde inzwischen gelöscht" });
    if (!r.id && !("name" in r.cells)) errors.push({ key: r.key, col: "name", msg: "Artikelname fehlt" });
    if (old && v.quantity === null) errors.push({ key: r.key, col: "quantity", msg: "Bestand fehlt" });
    if (old && v.kind === null) errors.push({ key: r.key, col: "kind", msg: "Art fehlt" });
    return { r, v, old };
  });
  // Artikelnummern dürfen nicht doppelt vergeben werden, auch nicht innerhalb der Eingabe
  const freed = new Set(parsed.filter((p) => p.old && "number" in p.v && p.v.number !== p.old.number).map((p) => p.old!.id));
  const taken = new Map<string, string>();
  for (const { r, v } of parsed) {
    if (typeof v.number !== "string") continue;
    const other = numbers.get(v.number);
    if (other && other.id !== r.id && !freed.has(other.id)) errors.push({ key: r.key, col: "number", msg: `Nummer ${v.number} gehört schon zu „${other.name}“${other.active ? "" : " (deaktiviert)"}` });
    else if (taken.has(v.number)) errors.push({ key: r.key, col: "number", msg: `Nummer ${v.number} ist doppelt eingetragen` });
    taken.set(v.number, r.key);
  }
  if (errors.length) {
    if (inApproval()) throw new Error(errors.slice(0, 3).map((e) => e.msg).join("; "));
    return { created: 0, updated: 0, errors };
  }

  const nr = await articleNumbers();
  taken.forEach((_, n) => nr.reserve(n));
  await prisma.$transaction(async (tx) => {
    for (const { r, v, old } of parsed) {
      const { category, yearly, nextDue, ...rest } = v;
      const data = { ...rest } as Prisma.ArticleUncheckedUpdateInput;
      if (category !== undefined) data.categoryId = category as string | null;
      if (rest.unit === null) data.unit = "Stk";
      if (old?.isBundle && !old.bundleFixed) delete data.quantity; // loses Set: Bestand kommt aus den Teilen
      if (rest.quantity === null) delete data.quantity;
      if (rest.kind === null) delete data.kind;
      let id = r.id;
      if (id) {
        if (rest.number === null) {
          const c = category !== undefined ? (category as string | null) : (await tx.article.findUniqueOrThrow({ where: { id }, select: { categoryId: true } })).categoryId;
          data.number = nr.next(c);
        }
        if (Object.keys(data).length) await tx.article.update({ where: { id }, data });
      } else {
        const a = await tx.article.create({ data: { ...data, name: rest.name as string, number: (rest.number as string | null | undefined) ?? nr.next((category as string | null | undefined) ?? null) } as Prisma.ArticleUncheckedCreateInput });
        id = a.id;
      }
      // Jährliche Prüfung: Haken legt sie an, Haken weg schaltet sie ab, ein Termin verschiebt sie
      if (yearly === undefined && nextDue === undefined) continue;
      const task = await tx.maintenanceTask.findFirst({ where: { articleId: id, ...YEARLY }, orderBy: [{ active: "desc" }, { nextDue: "asc" }] });
      const on = nextDue && !(yearly === false && r.id) ? true : (yearly ?? task?.active ?? false);
      if (!on) await tx.maintenanceTask.updateMany({ where: { articleId: id, ...YEARLY }, data: { active: false } });
      else {
        const due = nextDue ? new Date(`${nextDue}T00:00:00Z`) : null;
        if (task) await tx.maintenanceTask.update({ where: { id: task.id }, data: { active: true, ...(due ? { nextDue: due } : {}) } });
        else await tx.maintenanceTask.create({ data: { articleId: id, name: "Jährliche Prüfung", intervalDays: YEARLY.intervalDays, nextDue: due ?? addDays(today(), YEARLY.intervalDays) } });
      }
    }
  }, { timeout: 60_000 });
  revalidatePath("/backoffice/inventar", "layout");
  return { created: parsed.filter((p) => !p.old).length, updated: parsed.filter((p) => p.old).length, errors: [] };
}

export async function deleteArticle(f: FormData) {
  await gate("material", "lager.deleteArticle", "Artikel löschen", f);
  await requireBackoffice();
  const id = str(f, "id");
  try {
    // Laufende Kosten gehören nur zu diesem Artikel, Abos bleiben bestehen
    await prisma.$transaction([prisma.runningCost.deleteMany({ where: { type: "KOSTEN", articles: { some: { id } } } }), prisma.article.delete({ where: { id } })]);
  } catch {
    await prisma.article.update({ where: { id }, data: { active: false } });
  }
  redirect("/backoffice/inventar");
}

export async function saveUnit(f: FormData) {
  await gate("material", "lager.saveUnit", "Gerät speichern", f);
  await requireBackoffice();
  const id = str(f, "id");
  const articleId = str(f, "articleId");
  const hours = parseFloat(str(f, "hours").replace(",", "."));
  const data = { inventoryNo: opt(f, "inventoryNo"), serial: opt(f, "serial"), status: (str(f, "status") || "OK") as UnitStatus, purchaseDate: date(f, "purchaseDate"), note: opt(f, "note"), code: opt(f, "code"), ...(Number.isFinite(hours) ? { hours } : {}) };
  // Wo das Gerät liegt: Lagerort oder „u:“ und die Person
  const place = f.has("place") ? str(f, "place") : undefined;
  const at = place === undefined ? {} : place.startsWith("u:") ? { siteId: null, holderId: place.slice(2) } : { siteId: place || null, holderId: null };
  const old = id ? await prisma.inventoryUnit.findUniqueOrThrow({ where: { id }, select: { siteId: true, holderId: true } }) : null;
  if (id) await prisma.inventoryUnit.update({ where: { id }, data: { ...data, ...at } });
  else await prisma.inventoryUnit.create({ data: { ...data, ...at, articleId } });
  // Gerät umgezogen: ein Stück wandert auch in der Verteilung mit
  const before = old?.holderId ? `u:${old.holderId}` : (old?.siteId ?? "");
  if (place !== undefined && place !== before) {
    const { stock, spread, held } = await stockLevels();
    const count = (p: string) => (p.startsWith("u:") ? held.get(articleId)?.get(p.slice(2)) : spread.get(articleId)?.get(p)) ?? 0;
    const move = async (p: string, n: number) => {
      const quantity = count(p) + n;
      const userId = p.slice(2);
      if (!p.startsWith("u:")) await prisma.articleStock.upsert({ where: { articleId_siteId: { articleId, siteId: p } }, update: { quantity }, create: { articleId, siteId: p, quantity } });
      else if (quantity > 0) await prisma.personStock.upsert({ where: { articleId_userId: { articleId, userId } }, update: { quantity }, create: { articleId, userId, quantity } });
      else await prisma.personStock.deleteMany({ where: { articleId, userId } });
    };
    const taken = before && count(before) > 0 ? 1 : 0;
    const spare = (stock.get(articleId)?.toSpread ?? 0) - [...(spread.get(articleId)?.values() ?? [])].reduce((a, b) => a + b, 0);
    if (taken) await move(before, -1);
    if (place && spare + taken > 0) await move(place, 1);
  }
  revalidatePath(`/backoffice/inventar/${articleId}`);
}
export async function deleteUnit(f: FormData) {
  await gate("material", "lager.deleteUnit", "Gerät löschen", f);
  await requireBackoffice();
  await prisma.inventoryUnit.delete({ where: { id: str(f, "id") } });
  revalidatePath(`/backoffice/inventar/${str(f, "articleId")}`);
}

// ---------- Anlagen ----------
export async function saveRig(f: FormData) {
  await gate("material", "lager.saveRig", "Anlage speichern", f);
  await requireBackoffice();
  const id = str(f, "id");
  const data = { name: str(f, "name"), description: opt(f, "description"), customerDescription: opt(f, "customerDescription"), sortOrder: int(f, "sortOrder", 0), active: id ? f.get("active") === "on" : true };
  if (!data.name) return;
  if (id) await prisma.rig.update({ where: { id }, data });
  else {
    // Neue Anlagen hinten einreihen
    const last = await prisma.rig.aggregate({ _max: { sortOrder: true } });
    const r = await prisma.rig.create({ data: { ...data, sortOrder: (last._max.sortOrder ?? -1) + 1 } });
    redirect(`/backoffice/anlagen/${r.id}`);
  }
  revalidatePath("/backoffice/anlagen");
  revalidatePath(`/backoffice/anlagen/${id}`);
  revalidatePath("/buchen");
}
export async function deleteRig(f: FormData) {
  await gate("material", "lager.deleteRig", "Anlage löschen", f);
  await requireBackoffice();
  await prisma.rig.delete({ where: { id: str(f, "id") } });
  redirect("/backoffice/anlagen");
}

/** Position in einer Anlage oder einem Add-on (owner = rig | addon) */
export async function saveComponent(f: FormData) {
  await gate("material", "lager.saveComponent", "Anlagenteil speichern", f);
  await requireBackoffice();
  const owner = str(f, "owner");
  const ownerId = str(f, "ownerId");
  const id = str(f, "id");
  const data = { quantity: int(f, "quantity", 1), customerVisible: f.get("customerVisible") === "on" };
  const articleId = str(f, "articleId");
  if (owner === "rig") {
    if (id) await prisma.rigItem.update({ where: { id }, data: { ...data, note: opt(f, "note") } });
    else if (articleId) {
      const art = await prisma.article.findUnique({ where: { id: articleId } });
      await prisma.rigItem.create({ data: { ...data, customerVisible: f.has("customerVisible") ? data.customerVisible : !!art?.customerVisible, rigId: ownerId, articleId, note: opt(f, "note") } });
    }
    revalidatePath(`/backoffice/anlagen/${ownerId}`);
  } else {
    if (id) await prisma.addonArticle.update({ where: { id }, data });
    else if (articleId) await prisma.addonArticle.create({ data: { ...data, addonId: ownerId, articleId } });
    revalidatePath(`/backoffice/anlagen/addon/${ownerId}`);
  }
  revalidatePath("/buchen");
}
export async function deleteComponent(f: FormData) {
  await gate("material", "lager.deleteComponent", "Anlagenteil löschen", f);
  await requireBackoffice();
  const owner = str(f, "owner");
  const ownerId = str(f, "ownerId");
  if (owner === "rig") await prisma.rigItem.delete({ where: { id: str(f, "id") } });
  else await prisma.addonArticle.delete({ where: { id: str(f, "id") } });
  revalidatePath(owner === "rig" ? `/backoffice/anlagen/${ownerId}` : `/backoffice/anlagen/addon/${ownerId}`);
  revalidatePath("/buchen");
}

export async function saveArticleCategory(f: FormData) {
  await gate("material", "lager.saveArticleCategory", "Artikelkategorie speichern", f);
  await requireBackoffice();
  const id = str(f, "id");
  const parentId = opt(f, "parentId");
  const from = parseInt(str(f, "numberFrom"), 10);
  const to = parseInt(str(f, "numberTo"), 10);
  const data = {
    name: str(f, "name"),
    parentId: parentId && parentId !== id ? parentId : null,
    numberFrom: Number.isFinite(from) ? from : null,
    numberTo: Number.isFinite(to) ? to : null,
    sortOrder: int(f, "sortOrder", 0),
  };
  if (!data.name) return;
  if (id) await prisma.articleCategory.update({ where: { id }, data });
  else await prisma.articleCategory.create({ data });
  revalidatePath("/backoffice/inventar/kategorien");
}
export async function deleteArticleCategory(f: FormData) {
  await gate("material", "lager.deleteArticleCategory", "Artikelkategorie löschen", f);
  await requireBackoffice();
  const id = str(f, "id");
  const c = await prisma.articleCategory.findUnique({ where: { id } });
  if (!c) return;
  // Unterkategorien und Artikel rutschen eine Ebene nach oben
  await prisma.articleCategory.updateMany({ where: { parentId: id }, data: { parentId: c.parentId } });
  await prisma.article.updateMany({ where: { categoryId: id }, data: { categoryId: c.parentId } });
  await prisma.articleCategory.delete({ where: { id } });
  revalidatePath("/backoffice/inventar/kategorien");
}

// ---------- Prüfungen / Wartung ----------
const addDays = (d: Date, n: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + n));
const today = () => { const n = new Date(); return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())); };

export async function saveMaintenance(f: FormData) {
  await gate("material", "lager.saveMaintenance", "Prüfintervall speichern", f);
  await requireBackoffice();
  const id = str(f, "id");
  const articleId = str(f, "articleId");
  const intervalDays = Math.max(1, int(f, "intervalDays", 90));
  const data = { name: str(f, "name") || "Prüfung", intervalDays, unitId: opt(f, "unitId"), notes: opt(f, "notes"), nextDue: date(f, "nextDue") ?? addDays(today(), intervalDays), active: id ? f.get("active") === "on" : true };
  if (id) await prisma.maintenanceTask.update({ where: { id }, data });
  else await prisma.maintenanceTask.create({ data: { ...data, articleId } });
  revalidatePath(`/backoffice/inventar/${articleId}`);
  revalidatePath("/backoffice/inventar/pruefungen");
}

/** Prüfung erledigt: nächster Termin = heute + Intervall. */
export async function doneMaintenance(f: FormData) {
  await gate("material", "lager.doneMaintenance", "Prüfung als erledigt markieren", f);
  const user = await requireBackoffice();
  const t = await prisma.maintenanceTask.findUniqueOrThrow({ where: { id: str(f, "id") } });
  await prisma.maintenanceTask.update({ where: { id: t.id }, data: { lastDone: new Date(), lastBy: user.name, nextDue: addDays(today(), t.intervalDays) } });
  revalidatePath(`/backoffice/inventar/${t.articleId}`);
  revalidatePath("/backoffice/inventar/pruefungen");
}

export async function deleteMaintenance(f: FormData) {
  await gate("material", "lager.deleteMaintenance", "Prüfintervall löschen", f);
  await requireBackoffice();
  const t = await prisma.maintenanceTask.delete({ where: { id: str(f, "id") } });
  revalidatePath(`/backoffice/inventar/${t.articleId}`);
  revalidatePath("/backoffice/inventar/pruefungen");
}

// ---------- Sets (lose Sets und feste Einheiten) ----------
export async function setBundle(f: FormData) {
  await gate("material", "lager.setBundle", "Art des Sets ändern", f);
  await requireBackoffice();
  const id = str(f, "id");
  await prisma.article.update({ where: { id }, data: { ...setFlags(str(f, "setKind")), ...(str(f, "setKind") === "fixed" ? { quantity: Math.max(0, int(f, "quantity", 1)) } : {}) } });
  revalidatePath(`/backoffice/inventar/${id}`);
}

export async function addBundleItem(f: FormData) {
  await gate("material", "lager.addBundleItem", "Set-Bestandteil hinzufügen", f);
  await requireBackoffice();
  const bundleId = str(f, "id");
  const raw = str(f, "article");
  // Auswahl per Liste: "1234 · Name" oder nur Nummer/Name
  const nr = raw.split(" · ")[0].trim();
  const a = await prisma.article.findFirst({ where: { OR: [{ id: raw }, { number: nr }, { name: raw }], placeholder: false, NOT: { id: bundleId } } });
  if (!a) redirect(`/backoffice/inventar/${bundleId}?set=unbekannt#set`);
  if (setContains(a.id, bundleId, itemsByBundle(await prisma.bundleItem.findMany()))) redirect(`/backoffice/inventar/${bundleId}?set=kreis#set`);
  const qty = num(f, "quantity") ?? 1;
  const ex = await prisma.bundleItem.findFirst({ where: { bundleId, articleId: a.id } });
  if (ex) await prisma.bundleItem.update({ where: { id: ex.id }, data: { quantity: ex.quantity + qty } });
  else {
    const n = await prisma.bundleItem.count({ where: { bundleId } });
    await prisma.bundleItem.create({ data: { bundleId, articleId: a.id, quantity: qty, sortOrder: n } });
  }
  await prisma.article.update({ where: { id: bundleId }, data: { isBundle: true } });
  revalidatePath(`/backoffice/inventar/${bundleId}`);
}

export async function saveBundleItem(f: FormData) {
  await gate("material", "lager.saveBundleItem", "Set-Bestandteil ändern", f);
  await requireBackoffice();
  const it = await prisma.bundleItem.findUniqueOrThrow({ where: { id: str(f, "itemId") } });
  if (f.get("delete")) await prisma.bundleItem.delete({ where: { id: it.id } });
  else await prisma.bundleItem.update({ where: { id: it.id }, data: { quantity: num(f, "quantity") ?? it.quantity } });
  revalidatePath(`/backoffice/inventar/${it.bundleId}`);
}
