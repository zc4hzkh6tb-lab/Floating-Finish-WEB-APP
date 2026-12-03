import { prisma } from "./db";

export const INTERVALS: [number, string][] = [[7, "wöchentlich"], [30, "monatlich"], [90, "alle 3 Monate"], [180, "halbjährlich"], [365, "jährlich"], [730, "alle 2 Jahre"]];
export const intervalLabel = (d: number) => INTERVALS.find(([n]) => n === d)?.[1] ?? `alle ${d} Tage`;

/** Tage bis fällig (negativ = überfällig). */
export function daysUntil(d: Date) {
  const n = new Date();
  const t = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
  return Math.round((d.getTime() - t) / 86_400_000);
}

/** Anzahl fälliger Prüfungen (heute oder in den nächsten 7 Tagen) für die Erinnerung im Menü. */
export async function dueMaintenanceCount() {
  const until = new Date(Date.now() + 7 * 86_400_000);
  return prisma.maintenanceTask.count({ where: { active: true, nextDue: { lte: until }, article: { active: true } } });
}
