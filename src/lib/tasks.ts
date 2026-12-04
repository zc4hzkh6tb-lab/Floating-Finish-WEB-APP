import "server-only";
import { prisma } from "./db";
import { getSettings } from "./settings";

/** Nach dem Versenden eines Angebots automatisch eine Wiedervorlage „nachfassen“ anlegen (einmal je Angebot). */
export async function offerFollowUp(offerId: string, actor: string) {
  const days = parseInt((await getSettings()).wiedervorlage_tage, 10) || 0;
  if (days <= 0) return;
  const o = await prisma.offer.findUnique({ where: { id: offerId }, select: { id: true, number: true, bookingId: true, booking: { select: { eventName: true, ownerId: true } } } });
  if (!o) return;
  if (await prisma.task.findFirst({ where: { offerId: o.id, auto: "ANGEBOT_NACHFASSEN" } })) return;
  const due = new Date(Date.now() + days * 864e5);
  due.setUTCHours(7, 0, 0, 0);
  await prisma.task.create({ data: { bookingId: o.bookingId, offerId: o.id, auto: "ANGEBOT_NACHFASSEN", title: `Angebot A-${o.number} nachfassen (${o.booking.eventName})`, dueAt: due, assigneeId: o.booking.ownerId, createdBy: actor } });
}

/** Angebot angenommen/abgelehnt: automatische Nachfass-Aufgaben erledigen. */
export async function closeOfferTasks(offerId: string, by: string) {
  await prisma.task.updateMany({ where: { offerId, auto: "ANGEBOT_NACHFASSEN", done: false }, data: { done: true, doneAt: new Date(), doneBy: by } });
}

/** Datum + Uhrzeit in deutscher Zeit (Europe/Berlin) als UTC-Date, unabhängig von der Server-Zeitzone. */
export function berlin(date: string, time = "09:00") {
  const guess = new Date(`${date}T${time}:00Z`);
  const off = new Date(guess.toLocaleString("en-US", { timeZone: "Europe/Berlin" })).getTime() - new Date(guess.toLocaleString("en-US", { timeZone: "UTC" })).getTime();
  return new Date(guess.getTime() - off);
}
export const berlinToday = (plusDays = 0) => new Date(Date.now() + plusDays * 864e5).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
export const endOfToday = () => berlin(berlinToday(1), "00:00");

/** Offene Aufgaben, die heute fällig oder überfällig sind (für mich oder niemandem zugewiesen). */
export const dueTaskCount = (userId: string) => prisma.task.count({ where: { done: false, dueAt: { lte: endOfToday() }, OR: [{ assigneeId: userId }, { assigneeId: null }] } });
