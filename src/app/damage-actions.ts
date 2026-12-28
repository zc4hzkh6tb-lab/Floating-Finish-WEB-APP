"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { canSeeBooking } from "@/lib/access";
import { gate } from "@/lib/gate";
import { resolveCode } from "@/lib/scan";
import { notifyDamage, owningTeams } from "@/lib/damage";
import { siteOrigin } from "@/lib/project";
import type { UnitStatus } from "@prisma/client";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

const PHOTO_MAX = 1_500_000;
const photoOf = (f: FormData) => { const p = s(f, "photo"); return p.startsWith("data:image/") && p.length < PHOTO_MAX ? p : null; };
/** Zeitpunkt aus dem Formular (ISO), nie in der Zukunft. */
const whenOf = (f: FormData) => { const d = new Date(s(f, "happenedAt")); return Number.isNaN(+d) ? null : new Date(Math.min(+d, Date.now())); };
const facts = (f: FormData) => ({ text: s(f, "text").slice(0, 4000), cause: s(f, "cause").slice(0, 4000) || null, place: s(f, "place").slice(0, 200) || null, happenedAt: whenOf(f) });

/** Gescannten oder getippten Code einem Gerät zuordnen, für das Meldeformular. */
export async function findDevice(code: string) {
  await requireUser();
  const hit = await resolveCode(code);
  return hit ? { articleId: hit.article.id, unitId: hit.unit?.id ?? null } : null;
}

/** Schaden melden (Team-App oder Backoffice). Mit Gerät wird es sofort gesperrt (defekt). */
export async function reportDamage(f: FormData) {
  const u = await requireUser();
  const page = s(f, "from") === "backoffice" ? "/backoffice/inventar/schaeden" : "/app/schaden";
  const data = facts(f);
  const bookingId = s(f, "bookingId") || null;
  if (bookingId && !(await canSeeBooking(u, bookingId))) return;
  const article = await prisma.article.findUnique({ where: { id: s(f, "articleId") }, select: { id: true, quantity: true } });
  if (!article || !data.text) redirect(`${page}?fehler=1`);
  const unit = s(f, "unitId") ? await prisma.inventoryUnit.findFirst({ where: { id: s(f, "unitId"), articleId: article.id }, select: { id: true } }) : null;
  const quantity = unit ? 1 : Math.min(Math.max(1, article.quantity), Math.max(1, parseInt(s(f, "quantity"), 10) || 1));
  const chosen = s(f, "teamId") ? await prisma.crewTeam.findUnique({ where: { id: s(f, "teamId") }, select: { id: true } }) : null;
  const teams = chosen ? [chosen.id] : await owningTeams({ articleId: article.id, unitId: unit?.id ?? null, bookingId });
  const r = await prisma.damageReport.create({
    data: { ...data, articleId: article.id, unitId: unit?.id, bookingId, quantity, photo: photoOf(f), reportedBy: u.name, reporterId: u.id, teams: { connect: teams.map((id) => ({ id })) } },
  });
  if (unit) await prisma.inventoryUnit.update({ where: { id: unit.id }, data: { status: "DEFEKT" } });
  const origin = await siteOrigin();
  after(() => notifyDamage(r.id, origin));
  revalidatePath("/backoffice/inventar/schaeden");
  redirect(`${page}?ok=${r.number}`);
}

/** Eigene Meldung ergänzen, solange sie offen ist (z. B. nach „beschädigt“ beim Scannen). Gerät und Job bleiben. */
export async function supplementDamage(f: FormData) {
  const u = await requireUser();
  const id = s(f, "reportId");
  const data = facts(f);
  const photo = photoOf(f);
  if (!data.text) redirect(`/app/schaden/${id}?fehler=1`);
  await prisma.damageReport.updateMany({ where: { id, reporterId: u.id, status: "OFFEN" }, data: { ...data, ...(photo ? { photo } : {}) } });
  revalidatePath("/backoffice/inventar/schaeden");
  redirect(`/app/schaden/${id}?ok=1`);
}

/** Empfänger speichern: teamId leer = feste Empfänger für jeden Schaden. */
export async function saveDamageRecipients(f: FormData) {
  await gate("material", "damage.saveDamageRecipients", "Empfänger für Schäden speichern", f);
  const teamId = s(f, "teamId") || null;
  const users = await prisma.user.findMany({ where: { id: { in: f.getAll("users").map(String) } }, select: { id: true } });
  await prisma.$transaction([
    prisma.damageRecipient.deleteMany({ where: { teamId } }),
    prisma.damageRecipient.createMany({ data: users.map((x) => ({ userId: x.id, teamId })) }),
    ...(teamId ? [prisma.crewTeam.update({ where: { id: teamId }, data: { damageNotifyMembers: f.get("members") === "on" } })] : []),
  ]);
  revalidatePath("/backoffice/inventar/schaeden/empfaenger");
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
