"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { canSeeBooking } from "@/lib/access";
import { gate } from "@/lib/gate";
import { resolveCode } from "@/lib/scan";
import type { UnitStatus } from "@prisma/client";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Schaden melden (Team-App oder Backoffice). Mit Gerät wird es sofort gesperrt (defekt). */
export async function reportDamage(f: FormData) {
  const u = await requireUser();
  const text = s(f, "text").slice(0, 4000);
  let articleId = s(f, "articleId");
  let unitId = s(f, "unitId") || null;
  const code = s(f, "code");
  if (code) {
    const hit = await resolveCode(code);
    if (hit) { articleId = hit.article.id; unitId = hit.unit?.id ?? null; }
  }
  const bookingId = s(f, "bookingId") || null;
  if (bookingId && !(await canSeeBooking(u, bookingId))) return;
  const photo = s(f, "photo");
  if (!articleId || !text) redirect(`${s(f, "back") || "/app/schaden"}?fehler=1`);
  const r = await prisma.damageReport.create({
    data: { articleId, unitId, bookingId, text, photo: photo.startsWith("data:image/") && photo.length < 1_500_000 ? photo : null, reportedBy: u.name },
  });
  if (unitId) await prisma.inventoryUnit.update({ where: { id: unitId }, data: { status: "DEFEKT" } });
  revalidatePath("/backoffice/inventar/schaeden");
  redirect(`${s(f, "back") || "/app/schaden"}?ok=${r.number}`);
}

const UNIT_FOR: Record<string, UnitStatus> = { OFFEN: "DEFEKT", REPARATUR: "REPARATUR", ERLEDIGT: "OK", AUSGEMUSTERT: "AUSGEMUSTERT" };

/** Reparaturliste: Status, Kosten, Ergebnis. Der Gerätestatus folgt automatisch. */
export async function updateDamage(f: FormData) {
  await gate("material", "damage.updateDamage", "Schaden bearbeiten", f);
  await requireUser();
  const id = s(f, "id");
  const status = s(f, "status");
  if (!UNIT_FOR[status]) return;
  const cost = parseFloat(s(f, "cost").replace(",", "."));
  const r = await prisma.damageReport.update({
    where: { id },
    data: { status, cost: Number.isFinite(cost) ? cost : null, resolution: s(f, "resolution") || null, resolvedAt: status === "ERLEDIGT" || status === "AUSGEMUSTERT" ? new Date() : null },
  });
  if (r.unitId) {
    // Gerät erst freigeben, wenn keine andere offene Meldung mehr besteht
    const other = await prisma.damageReport.count({ where: { unitId: r.unitId, id: { not: r.id }, status: { in: ["OFFEN", "REPARATUR"] } } });
    if (!(status === "ERLEDIGT" && other)) await prisma.inventoryUnit.update({ where: { id: r.unitId }, data: { status: UNIT_FOR[status] } });
  }
  revalidatePath("/backoffice/inventar/schaeden");
}

export async function deleteDamage(f: FormData) {
  await gate("material", "damage.deleteDamage", "Schadensmeldung löschen", f);
  await prisma.damageReport.delete({ where: { id: s(f, "id") } });
  revalidatePath("/backoffice/inventar/schaeden");
}
