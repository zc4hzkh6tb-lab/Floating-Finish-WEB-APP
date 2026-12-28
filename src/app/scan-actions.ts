"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { canSeeBooking, isBackoffice } from "@/lib/access";
import { jobHours, resolveCode, scanStatus, unitLabel, type ScanStatus } from "@/lib/scan";
import { permsOf } from "@/lib/gate";
import { notifyDamage, owningTeams } from "@/lib/damage";
import { siteOrigin } from "@/lib/project";

export type ScanResult = { ok: boolean; msg: string; status: ScanStatus };

async function allowed(bookingId: string) {
  const u = await requireUser();
  if (!(await canSeeBooking(u, bookingId))) throw new Error("Kein Zugriff");
  if (isBackoffice(u)) {
    const p = await permsOf(u);
    if (p.jobs !== "EDIT" && p.material !== "EDIT" && u.role !== "ADMIN") throw new Error("Keine Berechtigung zum Scannen");
  }
  return u;
}

/** Ein Scan beim Packen (OUT) oder bei der Rückgabe (IN). */
export async function scanCode(bookingId: string, code: string, direction: "OUT" | "IN", damaged = false, quantity = 1): Promise<ScanResult> {
  const u = await allowed(bookingId);
  const hit = await resolveCode(code);
  if (!hit) return { ok: false, msg: `Unbekannter Code: ${code}`, status: await scanStatus(bookingId) };
  const { article, unit } = hit;
  const qty = unit ? 1 : Math.max(1, Math.round(quantity));
  if (unit) {
    const last = await prisma.scanEvent.findFirst({ where: { unitId: unit.id }, orderBy: { at: "desc" } });
    if (direction === "OUT" && unit.status !== "OK") return { ok: false, msg: `${article.name} (${unitLabel(unit)}) ist als ${unit.status.toLowerCase()} markiert und darf nicht raus.`, status: await scanStatus(bookingId) };
    if (direction === "OUT" && last?.direction === "OUT") {
      const other = last.bookingId === bookingId ? "diesen Job" : "einen anderen Job";
      return { ok: false, msg: `${article.name} (${unitLabel(unit)}) ist schon für ${other} gepackt.`, status: await scanStatus(bookingId) };
    }
    if (direction === "IN" && (!last || last.direction !== "OUT" || last.bookingId !== bookingId)) return { ok: false, msg: `${article.name} (${unitLabel(unit)}) wurde für diesen Job nicht ausgegeben.`, status: await scanStatus(bookingId) };
  }
  await prisma.scanEvent.create({ data: { bookingId, articleId: article.id, unitId: unit?.id, direction, quantity: qty, damaged: direction === "IN" && damaged, by: u.name } });
  if (direction === "IN" && unit) {
    const days = await prisma.bookingDay.findMany({ where: { bookingId }, select: { startTime: true, endTime: true } });
    await prisma.inventoryUnit.update({ where: { id: unit.id }, data: { hours: { increment: jobHours(days) }, ...(damaged ? { status: "DEFEKT" } : {}) } });
  }
  if (direction === "IN" && damaged) {
    const teams = await owningTeams({ articleId: article.id, unitId: unit?.id ?? null, bookingId });
    const r = await prisma.damageReport.create({ data: { articleId: article.id, unitId: unit?.id, bookingId, quantity: qty, text: "Bei der Rückgabe als beschädigt gescannt – bitte prüfen und ergänzen.", happenedAt: new Date(), reportedBy: u.name, reporterId: u.id, teams: { connect: teams.map((id) => ({ id })) } } });
    const origin = await siteOrigin();
    after(() => notifyDamage(r.id, origin));
  }
  revalidatePath(`/backoffice/anfragen/${bookingId}`);
  const name = `${qty !== 1 ? `${qty}× ` : ""}${article.name}${unit ? ` (${unitLabel(unit)})` : ""}`;
  return { ok: true, msg: `${direction === "OUT" ? "Gepackt" : "Zurück"}: ${name}${damaged && direction === "IN" ? " – Schaden gemeldet" : ""}`, status: await scanStatus(bookingId) };
}

/** Letzten Scan dieses Jobs zurücknehmen (Fehlscan). */
export async function undoLastScan(bookingId: string): Promise<ScanResult> {
  const u = await allowed(bookingId);
  const last = await prisma.scanEvent.findFirst({ where: { bookingId }, orderBy: { at: "desc" }, include: { article: true } });
  if (!last) return { ok: false, msg: "Nichts zum Zurücknehmen.", status: await scanStatus(bookingId) };
  await prisma.scanEvent.delete({ where: { id: last.id } });
  void u;
  return { ok: true, msg: `Zurückgenommen: ${last.article.name}`, status: await scanStatus(bookingId) };
}
