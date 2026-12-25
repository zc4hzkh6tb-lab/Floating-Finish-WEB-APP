import { todayDe, utcDay, iso } from "@/lib/calendar";
import { parseDay } from "@/lib/eventRows";

const DAY = 86400000;

/** Monat aus der Adresse (?monat=JJJJ-MM) samt Zeitraum des Monatsblatts inklusive Randtagen. */
export function monthRange(monat?: string, tag?: string) {
  const today = iso(todayDe());
  const month = utcDay(`${monat && /^\d{4}-(0[1-9]|1[0-2])$/.test(monat) ? monat : today.slice(0, 7)}-01`);
  const shift = (n: number) => iso(new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + n, 1))).slice(0, 7);
  return { month, key: iso(month).slice(0, 7), today, from: new Date(+month - 7 * DAY), to: new Date(+month + 38 * DAY), prev: shift(-1), next: shift(1), selected: tag && parseDay(tag) ? tag : undefined };
}
