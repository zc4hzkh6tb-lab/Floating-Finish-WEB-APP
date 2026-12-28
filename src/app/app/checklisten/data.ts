import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { todayDe } from "@/lib/calendar";
import { CHECKLIST_INCLUDE, CHECKLIST_STATUS, ensureChecklists } from "@/lib/checklists";

/** Bis zwei Tage nach der Veranstaltung sichtbar, damit auch der Abbau noch abgehakt werden kann. */
const current = (): Prisma.BookingRequestWhereInput => ({ status: { not: "ABGESAGT" }, days: { some: { date: { gte: new Date(+todayDe() - 2 * 86400000) } } } });

async function load(where: Prisma.BookingRequestWhereInput) {
  await ensureChecklists(where);
  const jobs = await prisma.bookingRequest.findMany({
    where,
    select: { id: true, eventName: true, eventLocation: true, days: { orderBy: { date: "asc" } }, staff: { select: { userId: true, status: true } }, checklists: CHECKLIST_INCLUDE },
  });
  return jobs.sort((a, b) => +a.days[0].date - +b.days[0].date);
}

/** Kommende Jobs, bei denen die Person zugesagt hat. */
export const myChecklistJobs = (userId: string) => load({ ...current(), staff: { some: { userId, status: "ZUGESAGT" } } });

/** Alle kommenden Aufträge, nur für Zugänge mit Backoffice. */
export const allChecklistJobs = () => load({ ...current(), status: { in: [...CHECKLIST_STATUS, "DURCHGEFUEHRT"] } });
