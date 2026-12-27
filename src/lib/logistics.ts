import "server-only";
import { prisma } from "./db";
import { snapshot } from "./documents";
import { geocodeMany, lookup } from "./geo";
import { getSettings } from "./settings";

/** Ladung eines Jobs aus der Packliste: Gewicht (kg) und Volumen (m³), dazu Anzahl Artikel ohne Angaben. */
export async function jobLoad(bookingId: string) {
  const doc = await snapshot(bookingId, "PACKLISTE", null);
  // Was Personen selbst mitbringen, fährt nicht im Transporter
  const d = { lines: doc.lines.filter((l) => !l.broughtBy) };
  const weight = d.lines.reduce((n, l) => n + (l.weightKg ?? 0) * l.quantity, 0);
  const volume = d.lines.reduce((n, l) => n + (l.volumeL ?? 0) * l.quantity, 0) / 1000;
  const missing = d.lines.filter((l) => l.kind === "ARTICLE" && !l.bundle && !l.inSetWeight && l.weightKg == null).length;
  return { weight, volume, missing };
}

const rad = (x: number) => (x * Math.PI) / 180;
function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** Grobe Fahrtstrecke Lager → VA-Ort (Luftlinie × 1,25, Transporter ~75 km/h). */
export async function travelInfo(bookingId: string) {
  const [b, s] = await Promise.all([prisma.bookingRequest.findUniqueOrThrow({ where: { id: bookingId }, include: { locationRef: true } }), getSettings()]);
  const from = s.lager_adresse || s.firma_adresse.replace(/\n/g, ", ");
  const to = b.locationRef ? [b.locationRef.street, [b.locationRef.zip, b.locationRef.city].filter(Boolean).join(" "), b.locationRef.country].filter(Boolean).join(", ") : b.eventLocation;
  const { points } = await geocodeMany([from, to], 2);
  const p1 = lookup(points, from);
  const p2 = lookup(points, to);
  if (!p1 || !p2) return { from, to, km: null as number | null, minutes: null as number | null };
  const dist = km(p1, p2) * 1.25;
  return { from, to, km: Math.round(dist), minutes: Math.round((dist / 75) * 60 / 5) * 5 };
}

/** Fahrzeuge, die an einem der Tage dieses Jobs schon bei einem anderen Job eingeplant sind. */
export async function vehicleConflicts(bookingId: string) {
  const days = await prisma.bookingDay.findMany({ where: { bookingId }, select: { date: true } });
  if (!days.length) return new Map<string, string[]>();
  const other = await prisma.jobVehicle.findMany({
    where: { bookingId: { not: bookingId }, booking: { status: { not: "ABGESAGT" }, days: { some: { date: { in: days.map((d) => d.date) } } } } },
    include: { booking: { select: { number: true, eventName: true } } },
  });
  const out = new Map<string, string[]>();
  for (const o of other) out.set(o.vehicleId, [...(out.get(o.vehicleId) ?? []), `#${o.booking.number} ${o.booking.eventName}`]);
  return out;
}
