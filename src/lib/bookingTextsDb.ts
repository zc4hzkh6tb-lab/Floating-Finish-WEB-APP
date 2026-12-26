import { prisma } from "./db";
import { BOOKING_TEXTS, bookingTextDbKey, type BookingTextDef, type BookingTextKey, type BookingTexts } from "./bookingTexts";

/** Alle Texte der Buchungsseite, mit den Änderungen aus dem Backoffice. */
export async function loadBookingTexts(): Promise<BookingTexts> {
  const defs = Object.entries(BOOKING_TEXTS) as [BookingTextKey, BookingTextDef][];
  const rows = await prisma.setting.findMany({ where: { key: { in: defs.map(([k]) => bookingTextDbKey(k)) } } });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return Object.fromEntries(
    defs.map(([k, t]) => {
      const v = map.get(bookingTextDbKey(k));
      return [k, v == null || (!v && !t.optional) ? t.def : v];
    }),
  ) as BookingTexts;
}
