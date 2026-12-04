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

/** Standard-Empfänger für Mails zu einem Job: Rechnungsadresse/Veranstalter, sonst Ansprechpartner der Anfrage. */
export async function mailTo(bookingId: string, billing = false) {
  const b = await prisma.bookingRequest.findUnique({ where: { id: bookingId }, select: { contactEmail: true, contactName: true, organizerRef: { select: { email: true, billingEmail: true, contactName: true } } } });
  const o = b?.organizerRef;
  const to = (billing ? o?.billingEmail : null) || b?.contactEmail || o?.email || "";
  const name = b?.contactName || o?.contactName || "";
  return { to, greeting: name ? `Hallo ${name},` : "Sehr geehrte Damen und Herren," };
}

export async function siteOrigin() {
  const h = await (await import("next/headers")).headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host") ?? ""}`;
}
