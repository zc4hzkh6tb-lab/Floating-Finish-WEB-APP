"use server";

import { gate } from "@/lib/gate";
import { nextArticleNumber } from "@/lib/articles";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ArticleKind, UnitStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireBackoffice } from "@/lib/auth";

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
    const a = await prisma.article.create({ data });
    redirect(`/backoffice/inventar/${a.id}`);
  }
  revalidatePath("/backoffice/inventar");
  revalidatePath(`/backoffice/inventar/${id}`);
}
export async function deleteArticle(f: FormData) {
  await gate("material", "lager.deleteArticle", "Artikel löschen", f);
  await requireBackoffice();
  const id = str(f, "id");
  try {
    await prisma.article.delete({ where: { id } });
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
  if (id) await prisma.inventoryUnit.update({ where: { id }, data });
  else await prisma.inventoryUnit.create({ data: { ...data, articleId } });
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
    const r = await prisma.rig.create({ data });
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

// ---------- Bundles ----------
export async function setBundle(f: FormData) {
  await gate("material", "lager.setBundle", "Bundle ein-/ausschalten", f);
  await requireBackoffice();
  const id = str(f, "id");
  await prisma.article.update({ where: { id }, data: { isBundle: f.get("isBundle") === "on" } });
  revalidatePath(`/backoffice/inventar/${id}`);
}

export async function addBundleItem(f: FormData) {
  await gate("material", "lager.addBundleItem", "Bundle-Bestandteil hinzufügen", f);
  await requireBackoffice();
  const bundleId = str(f, "id");
  const raw = str(f, "article");
  // Auswahl per Liste: "1234 · Name" oder nur Nummer/Name
  const nr = raw.split(" · ")[0].trim();
  const a = await prisma.article.findFirst({ where: { OR: [{ id: raw }, { number: nr }, { name: raw }], NOT: { id: bundleId } } });
  if (!a) return;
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
  await gate("material", "lager.saveBundleItem", "Bundle-Bestandteil ändern", f);
  await requireBackoffice();
  const it = await prisma.bundleItem.findUniqueOrThrow({ where: { id: str(f, "itemId") } });
  if (f.get("delete")) await prisma.bundleItem.delete({ where: { id: it.id } });
  else await prisma.bundleItem.update({ where: { id: it.id }, data: { quantity: num(f, "quantity") ?? it.quantity } });
  revalidatePath(`/backoffice/inventar/${it.bundleId}`);
}
