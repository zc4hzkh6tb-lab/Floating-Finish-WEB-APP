import "server-only";
import { prisma } from "./db";

const day = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Belegung der Crew in einem Zeitraum: je Person und Tag gebucht (Job), angefragt oder gesperrt (nicht verfügbar).
 */
export async function crewBusy(from: Date, to: Date, excludeBooking?: string) {
  const [staff, blocked] = await Promise.all([
    prisma.staffRequestDay.findMany({
      where: { day: { date: { gte: from, lte: to } }, staffRequest: { status: { in: ["OFFEN", "ZUGESAGT"] }, ...(excludeBooking ? { bookingId: { not: excludeBooking } } : {}), booking: { status: { not: "ABGESAGT" } } } },
      include: { day: { select: { date: true } }, staffRequest: { select: { userId: true, status: true, task: true, booking: { select: { id: true, number: true, eventName: true } } } } },
    }),
    prisma.unavailability.findMany({ where: { date: { gte: from, lte: to } } }),
  ]);
  type Cell = { jobs: { id: string; number: number; name: string; task: string; confirmed: boolean }[]; blocked: string | null };
  const map = new Map<string, Cell>(); // userId|date
  const cell = (u: string, d: string) => { const k = `${u}|${d}`; const c = map.get(k) ?? { jobs: [], blocked: null }; map.set(k, c); return c; };
  for (const s of staff) cell(s.staffRequest.userId, day(s.day.date)).jobs.push({ id: s.staffRequest.booking.id, number: s.staffRequest.booking.number, name: s.staffRequest.booking.eventName, task: s.staffRequest.task, confirmed: s.staffRequest.status === "ZUGESAGT" });
  for (const b of blocked) cell(b.userId, day(b.date)).blocked = b.note ?? "nicht verfügbar";
  return { get: (userId: string, date: Date | string) => map.get(`${userId}|${typeof date === "string" ? date : day(date)}`) };
}

/** Konflikte für die Tage eines Jobs: je Person eine kurze Beschreibung (gesperrt / anderer Job). */
export async function crewConflicts(bookingId: string) {
  const days = await prisma.bookingDay.findMany({ where: { bookingId }, select: { date: true } });
  if (!days.length) return new Map<string, string[]>();
  const ds = days.map((d) => d.date).sort((a, b) => +a - +b);
  const busy = await crewBusy(ds[0], ds[ds.length - 1], bookingId);
  const users = await prisma.user.findMany({ where: { active: true }, select: { id: true } });
  const out = new Map<string, string[]>();
  for (const u of users) {
    const notes: string[] = [];
    for (const d of ds) {
      const c = busy.get(u.id, d);
      if (!c) continue;
      const when = d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
      if (c.blocked) notes.push(`${when} nicht verfügbar`);
      for (const j of c.jobs) notes.push(`${when} #${j.number} ${j.confirmed ? "zugesagt" : "angefragt"}`);
    }
    if (notes.length) out.set(u.id, notes);
  }
  return out;
}
