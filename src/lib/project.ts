import "server-only";
import { prisma } from "./db";
import { fmtDay } from "./labels";
import type { ProjectInfo } from "@/app/backoffice/DocHeader";

/** Kopfdaten eines Jobs für Dokumente (Briefkopf, Projektkopf, Empfänger). */
export async function projectHead(id: string) {
  const b = await prisma.bookingRequest.findUnique({ where: { id }, include: { days: { orderBy: { date: "asc" } }, organizerRef: true, owner: true } });
  if (!b) return null;
  const org = b.organizerRef;
  const project: ProjectInfo = {
    number: b.number, eventName: b.eventName, organizer: b.organizer, location: b.eventLocation,
    days: b.days.map((d) => `${fmtDay(d.date)} ${d.startTime}–${d.endTime}`), contact: [b.contactName, b.contactPhone, b.contactEmail].filter(Boolean).join(" · "),
    owner: b.owner?.name ?? null, updatedAt: b.updatedAt.toISOString(),
  };
  const recipient = org ? [org.name, org.contactName, org.street, [org.zip, org.city].filter(Boolean).join(" "), org.country].filter((x): x is string => !!x) : [b.organizer, b.contactName];
  return { b, project, recipient };
}
