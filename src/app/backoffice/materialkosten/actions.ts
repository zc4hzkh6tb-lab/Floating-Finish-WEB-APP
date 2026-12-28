"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { gate } from "@/lib/gate";
import { requireBackoffice } from "@/lib/auth";
import { COST_GROUPS, parseNum, RHYTHMS } from "@/lib/costing";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => { const v = parseNum(f.get(k)); return v == null || v < 0 ? null : v; };
const day = (f: FormData, k: string) => { const d = new Date(`${str(f, k)}T00:00:00Z`); return Number.isNaN(+d) ? null : d; };
// Kosten stehen im Job, im Kostenrechner, beim Artikel und in den Auswertungen
const refresh = () => revalidatePath("/backoffice", "layout");

function base(f: FormData) {
  const amount = num(f, "amount");
  if (amount == null) return null;
  const rhythm = RHYTHMS.find(([k]) => k === str(f, "rhythm"))?.[0] ?? "JAHR:1";
  const [per, every] = rhythm.split(":");
  // Kosten je Vermietung gelten immer je Stück, denn jedes Stück wird einzeln vermietet
  return { amount, per, every: Number(every), perPiece: per === "MIETTAG" || per === "EINSATZ" || str(f, "scope") !== "gesamt", note: str(f, "note") || null };
}

/** Laufende Kosten in den Stammdaten eines Artikels. */
export async function saveArticleCost(f: FormData) {
  await gate("material", "costs.saveArticleCost", "Laufende Kosten eines Artikels speichern", f);
  await requireBackoffice();
  const data = base(f);
  if (!data) return;
  const group = COST_GROUPS.find(([k]) => k === str(f, "category")) ?? COST_GROUPS[0];
  const all = { ...data, category: group[0], name: str(f, "name") || group[1] };
  const costId = str(f, "costId");
  if (costId) await prisma.runningCost.updateMany({ where: { id: costId, type: "KOSTEN" }, data: all });
  else await prisma.runningCost.create({ data: { ...all, type: "KOSTEN", articles: { connect: { id: str(f, "articleId") } } } });
  refresh();
}

export async function deleteArticleCost(f: FormData) {
  await gate("material", "costs.deleteArticleCost", "Laufende Kosten eines Artikels löschen", f);
  await requireBackoffice();
  await prisma.runningCost.deleteMany({ where: { id: str(f, "costId"), type: "KOSTEN" } });
  refresh();
}

/** Neupreis und erwartete Nutzung, dieselben Werte wie im Kostenrechner. */
export async function saveArticleUse(f: FormData) {
  await gate("material", "costs.saveArticleUse", "Neupreis und erwartete Nutzung speichern", f);
  await requireBackoffice();
  const articleId = str(f, "articleId");
  const data = { newPrice: num(f, "newPrice"), lifeYears: num(f, "lifeYears"), daysPerYear: num(f, "daysPerYear") };
  await prisma.costing.upsert({ where: { articleId }, update: data, create: { ...data, articleId } });
  refresh();
}

export async function saveSubscription(f: FormData) {
  await gate("angebote", "costs.saveSubscription", "Abo speichern", f);
  await requireBackoffice();
  const data = base(f);
  if (!data) return;
  const ids = [...new Set(f.getAll("articleIds").map(String))].map((id) => ({ id }));
  const all = { ...data, name: str(f, "name") || "Abo", vendor: str(f, "vendor") || null, startDate: day(f, "startDate"), endDate: day(f, "endDate"), cancelBy: day(f, "cancelBy") };
  const costId = str(f, "costId");
  if (costId) await prisma.runningCost.update({ where: { id: costId, type: "ABO" }, data: { ...all, articles: { set: ids } } });
  else await prisma.runningCost.create({ data: { ...all, type: "ABO", articles: { connect: ids } } });
  refresh();
}

export async function deleteSubscription(f: FormData) {
  await gate("angebote", "costs.deleteSubscription", "Abo löschen", f);
  await requireBackoffice();
  await prisma.runningCost.deleteMany({ where: { id: str(f, "costId"), type: "ABO" } });
  refresh();
}
