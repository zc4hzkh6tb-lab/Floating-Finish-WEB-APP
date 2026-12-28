import "server-only";
import { recipientOf } from "@/lib/contacts";
import { prisma } from "./db";
import { fmtDay } from "./labels";
import type { ProjectInfo } from "@/app/backoffice/DocHeader";

/** Kopfdaten eines Jobs für Dokumente (Briefkopf, Projektkopf, Empfänger). */
export async function projectHead(id: string) {
  const b = await prisma.bookingRequest.findUnique({ where: { id }, include: { days: { orderBy: { date: "asc" } }, organizerRef: true, owner: true } });
  if (!b) return null;
  const project: ProjectInfo = {
    number: b.number, eventName: b.eventName, organizer: b.organizer, location: b.eventLocation,
    days: b.days.map((d) => `${fmtDay(d.date)} ${d.startTime}–${d.endTime}`), contact: [b.contactName, b.contactPhone, b.contactEmail].filter(Boolean).join(" · "),
    owner: b.owner?.name ?? null, updatedAt: b.updatedAt.toISOString(),
  };
  const recipient = recipientOf(b);
  return { b, project, recipient };
}

/** Standard-Empfänger für Mails zu einem Job: Ansprechpartner vor Ort, bei Rechnungen (billing) der Ansprechpartner für Finanzen. */
export async function mailTo(bookingId: string, billing = false) {
  const b = await prisma.bookingRequest.findUnique({ where: { id: bookingId }, select: { contactEmail: true, contactName: true, billingContactEmail: true, billingContactName: true, organizerRef: { select: { email: true, billingEmail: true, contactName: true } } } });
  const o = b?.organizerRef;
  const to = (billing ? b?.billingContactEmail || o?.billingEmail : null) || b?.contactEmail || o?.email || "";
  const name = (billing && b?.billingContactEmail ? b.billingContactName : null) || b?.contactName || o?.contactName || "";
  return { to, greeting: name ? `Hallo ${name},` : "Sehr geehrte Damen und Herren," };
}

export async function siteOrigin() {
  const h = await (await import("next/headers")).headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host") ?? ""}`;
}
