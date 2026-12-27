"use server";

import { gate, planArea } from "@/lib/gate";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireBackoffice } from "@/lib/auth";

export async function savePlanData(id: string, data: unknown) {
  await gate(await planArea(id), "plaene.savePlanData", "Plan zeichnen/speichern", id, data);
  await requireBackoffice();
  const json = JSON.stringify(data);
  if (json.length > 4_000_000) throw new Error("Plan zu groß (Hintergrundbild verkleinern)");
  await prisma.plan.update({ where: { id }, data: { data: JSON.parse(json) as Prisma.InputJsonValue } });
  revalidatePath(`/backoffice/plaene/${id}`);
}

export async function savePlanMeta(f: FormData) {
  await gate(await planArea(String(f.get("id"))), "plaene.savePlanMeta", "Plan-Name/Hintergrund ändern", f);
  await requireBackoffice();
  const id = String(f.get("id"));
  await prisma.plan.update({ where: { id }, data: { name: String(f.get("name") || "Plan"), bookingId: String(f.get("bookingId") || "") || null, visibleToTeam: f.get("visibleToTeam") === "on" } });
  revalidatePath(`/backoffice/plaene/${id}`);
  revalidatePath("/backoffice/plaene");
}

export async function deletePlan(f: FormData) {
  await gate(await planArea(String(f.get("id"))), "plaene.deletePlan", "Plan löschen", f);
  await requireBackoffice();
  await prisma.plan.delete({ where: { id: String(f.get("id")) } });
  redirect("/backoffice/plaene");
}

export async function saveSymbolSet(f: FormData) {
  await gate("plaene", "plaene.saveSymbolSet", "Symbol-Set speichern", f);
  await requireBackoffice();
  const id = String(f.get("id") ?? "");
  const name = String(f.get("name") ?? "").trim();
  if (!name) return;
  const data = { name, teamId: String(f.get("teamId") ?? "") || null, sortOrder: parseInt(String(f.get("sortOrder") ?? "0"), 10) || 0 };
  const symbols = f.getAll("symbols").map((s) => ({ id: String(s) }));
  if (id) await prisma.planSymbolSet.update({ where: { id }, data: { ...data, symbols: { set: symbols } } });
  else await prisma.planSymbolSet.create({ data: { ...data, symbols: { connect: symbols } } }).catch(() => null);
  revalidatePath("/backoffice/plaene/sets");
}

export async function deleteSymbolSet(f: FormData) {
  await gate("plaene", "plaene.deleteSymbolSet", "Symbol-Set löschen", f);
  await requireBackoffice();
  await prisma.planSymbolSet.delete({ where: { id: String(f.get("id")) } });
  revalidatePath("/backoffice/plaene/sets");
}

async function planArticles() {
  const { categoryTree } = await import("@/lib/articles");
  const [tree, arts] = await Promise.all([categoryTree(), prisma.article.findMany({ where: { active: true }, select: { id: true, number: true, name: true, categoryId: true } })]);
  return arts.map((a) => ({ id: a.id, number: a.number, name: a.name, path: (a.categoryId && tree.byId.get(a.categoryId)?.path) || "" }));
}

/** Geräte und Kabel aus dem Plan in die Positionen des Jobs übernehmen. Fehlende Mengen werden ergänzt, nichts wird reduziert. */
export async function planToPositions(f: FormData) {
  await gate("jobs", "plaene.planToPositions", "Plan-Material in Positionen übernehmen", f);
  const user = await requireBackoffice();
  const id = String(f.get("id"));
  const { sectionPacking } = await import("@/lib/plan");
  const plan = await prisma.plan.findUniqueOrThrow({ where: { id } });
  if (!plan.bookingId) return;
  const bookingId = plan.bookingId;
  const need = new Map<string, number>();
  const free: string[] = [];
  for (const rows of sectionPacking(plan.data as never, await planArticles()).values())
    for (const r of rows) {
      if (r.articleId) need.set(r.articleId, (need.get(r.articleId) ?? 0) + r.qty);
      else free.push(`${r.qty}× ${r.name}`);
    }
  const [cur, arts, dayCount] = await Promise.all([
    prisma.jobPosition.findMany({ where: { bookingId, staffRequestId: null }, orderBy: { sortOrder: "asc" } }),
    prisma.article.findMany({ where: { id: { in: [...need.keys()] } } }),
    prisma.bookingDay.count({ where: { bookingId } }),
  ]);
  let order = cur.at(-1)?.sortOrder ?? 0;
  let added = 0;
  const create: Prisma.JobPositionCreateManyInput[] = [];
  for (const a of arts) {
    const want = need.get(a.id) ?? 0;
    const have = cur.filter((p) => p.articleId === a.id && p.kind === "ARTICLE").reduce((n, p) => n + p.quantity, 0);
    if (want <= have) continue;
    const row = cur.find((p) => p.articleId === a.id && p.kind === "ARTICLE");
    if (row) await prisma.jobPosition.update({ where: { id: row.id }, data: { quantity: row.quantity + want - have } });
    else create.push({ bookingId, kind: "ARTICLE", articleId: a.id, number: a.number, name: a.name, quantity: want - have, unit: a.unit, days: Math.max(1, dayCount), unitPrice: 0, sortOrder: 0 });
    added++;
  }
  if (create.length) {
    create.unshift({ bookingId, kind: "HEADING", name: `Material aus Plan „${plan.name}“`, quantity: 0, unit: "", days: 1, unitPrice: 0, sortOrder: 0 });
    create.forEach((c) => (c.sortOrder = ++order));
    await prisma.jobPosition.createMany({ data: create });
  }
  if (free.length) await prisma.jobPosition.create({ data: { bookingId, kind: "NOTE", name: "Notiz", description: `Aus Plan ohne Inventarartikel: ${free.join(", ")}`, quantity: 0, unit: "", days: 1, unitPrice: 0, sortOrder: ++order } });
  await prisma.bookingEvent.create({ data: { bookingId, text: `Material aus Plan „${plan.name}“ übernommen (${added} Artikel)`, actor: user.name } });
  redirect(`/backoffice/anfragen/${bookingId}?tab=positionen`);
}

/** Plan als Vorlage kopieren (ohne Job). */
export async function copyPlanAsTemplate(f: FormData) {
  await gate("plaene", "plaene.copyPlanAsTemplate", "Plan als Vorlage speichern", f);
  await requireBackoffice();
  const p = await prisma.plan.findUniqueOrThrow({ where: { id: String(f.get("id")) } });
  const name = String(f.get("name") || "").trim() || `Vorlage ${p.name}`;
  const copy = await prisma.plan.create({ data: { name, data: p.data as Prisma.InputJsonValue, visibleToTeam: p.visibleToTeam } });
  redirect(`/backoffice/plaene/${copy.id}`);
}
