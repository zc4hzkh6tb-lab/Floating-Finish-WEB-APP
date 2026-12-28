import "server-only";
import type { BookingStatus, Prisma } from "@prisma/client";
import { prisma } from "./db";

/** Aufträge vor der Veranstaltung: hier kommen automatische Listen von selbst dazu. */
export const CHECKLIST_STATUS: BookingStatus[] = ["BESTAETIGT", "IN_PLANUNG", "GEPLANT"];
const CLOSED: BookingStatus[] = ["DURCHGEFUEHRT", "ABGERECHNET", "ABGESAGT"];

export const CHECKLIST_INCLUDE = {
  where: { removed: false },
  include: { items: { orderBy: { sortOrder: "asc" } } },
  orderBy: { createdAt: "asc" },
} satisfies Prisma.BookingRequest$checklistsArgs;

/**
 * Legt fehlende Checklisten an: „automatisch“ einmal fürs ganze Team, Positions-Listen für jede Person mit Zusage.
 * Gilt für Aufträge und für Jobs, in denen schon jemand zugesagt hat. Im Job entfernte Listen kommen nicht zurück.
 */
export async function ensureChecklists(where: Prisma.BookingRequestWhereInput) {
  const templates = await prisma.checklistTemplate.findMany({ where: { active: true, OR: [{ auto: true }, { positionId: { not: null } }] }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
  if (!templates.length) return;
  const jobs = await prisma.bookingRequest.findMany({
    where: { AND: [where, { status: { notIn: CLOSED }, OR: [{ status: { in: CHECKLIST_STATUS } }, { staff: { some: { status: "ZUGESAGT" } } }] }] },
    select: {
      id: true,
      checklists: { select: { templateId: true, userId: true, name: true } },
      staff: { where: { status: "ZUGESAGT" }, select: { userId: true, task: true, positionId: true, user: { select: { positions: { select: { id: true } } } } } },
    },
  });
  const names = await prisma.position.findMany({ where: { active: true }, select: { id: true, name: true } });
  // „Kamera Erdwall“ passt zur gleichnamigen Position und auch zu „Kamera“
  const taskPositions = (task: string) => {
    const t = `${task.trim().toLowerCase()} `;
    return names.filter((p) => t.startsWith(p.name.toLowerCase()) && !/[\p{L}\p{N}]/u.test(t[p.name.length])).map((p) => p.id);
  };
  for (const b of jobs) {
    const want: { template: (typeof templates)[number]; userId: string | null }[] = templates.filter((t) => t.auto && !t.positionId).map((template) => ({ template, userId: null }));
    for (const s of b.staff) {
      // Die Aufgabe im Job zählt. Gibt es dafür keine Vorlage, gelten die Positionen aus der Personalakte.
      const job = [...taskPositions(s.task), ...(s.positionId ? [s.positionId] : [])];
      const positions = templates.some((t) => t.positionId && job.includes(t.positionId)) ? job : s.user.positions.map((p) => p.id);
      for (const template of templates)
        if (template.positionId && positions.includes(template.positionId) && !want.some((w) => w.template.id === template.id && w.userId === s.userId)) want.push({ template, userId: s.userId });
    }
    const missing = (have: { templateId: string | null; userId: string | null; name: string }[]) =>
      want.filter((w) => !have.some((c) => c.userId === w.userId && (c.templateId === w.template.id || (!c.templateId && c.name === w.template.name))));
    if (!missing(b.checklists).length) continue;
    // Öffnen zwei Leute den Job gleichzeitig, soll trotzdem nur eine Liste entstehen
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`checklisten-${b.id}`}))`;
      const have = await tx.checklist.findMany({ where: { bookingId: b.id }, select: { templateId: true, userId: true, name: true } });
      const now = Date.now();
      let n = 0;
      for (const { template: t, userId } of missing(have))
        await tx.checklist.create({ data: { bookingId: b.id, userId, templateId: t.id, name: t.name, createdAt: new Date(now + n++), items: { create: t.items.map((text, i) => ({ text, sortOrder: i })) } } });
    });
  }
}

type ListLike = { userId: string | null; items: { done: boolean }[] };

/** Persönliche Listen zählen nur, solange die Person im Job dabei ist. */
export const activeChecklists = <T extends ListLike>(lists: T[], staff: { userId: string; status: string }[]) =>
  lists.filter((c) => !c.userId || staff.some((s) => s.userId === c.userId && (s.status === "ZUGESAGT" || s.status === "OFFEN")));

export const checklistCount = (lists: ListLike[]) => {
  const items = lists.flatMap((c) => c.items);
  return { done: items.filter((i) => i.done).length, total: items.length };
};
