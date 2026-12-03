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
