import "server-only";
import type { BookingStatus } from "@prisma/client";
import { prisma } from "./db";
import { geocodeMany, lookup } from "./geo";
import { STATUS_LABEL } from "./labels";

const ORDER: BookingStatus[] = ["BESTAETIGT", "IN_PLANUNG", "GEPLANT", "DURCHGEFUEHRT", "ABGERECHNET"];
export const isOrder = (s: BookingStatus) => ORDER.includes(s);

const day = (d: Date) => d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const sameDay = (a: Date, b: Date) => a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);

/** Serientermine eines Jahres mit zugeordnetem oder passendem Job (gleiche Serie, gleicher Tag). */
export async function seriesOverview(year: number) {
  const from = new Date(Date.UTC(year, 0, 1));
  const to = new Date(Date.UTC(year + 1, 0, 1));
  const [events, bookings] = await Promise.all([
    prisma.seriesEvent.findMany({ where: { date: { gte: from, lt: to } }, orderBy: [{ date: "asc" }, { name: "asc" }], include: { series: true, booking: true } }),
    prisma.bookingRequest.findMany({
      where: { status: { not: "ABGESAGT" }, days: { some: { date: { gte: from, lt: to } } } },
      select: { id: true, number: true, eventName: true, status: true, days: { select: { date: true } }, series: { select: { seriesId: true } } },
    }),
  ]);
  return events.map((e) => {
    const match = e.booking
      ? bookings.find((b) => b.id === e.bookingId) ?? null
      : bookings.find((b) => b.series.some((s) => s.seriesId === e.seriesId) && b.days.some((d) => sameDay(d.date, e.date) || (e.endDate && d.date >= e.date && d.date <= e.endDate))) ?? null;
    return { ...e, job: match, linked: !!e.bookingId };
  });
}

export async function mapPoints(year: number, withStaff: boolean) {
  const from = new Date(Date.UTC(year, 0, 1));
  const to = new Date(Date.UTC(year + 1, 0, 1));
  const [bookings, overview, teams, staff] = await Promise.all([
    prisma.bookingRequest.findMany({
      where: { status: { not: "ABGESAGT" }, days: { some: { date: { gte: from, lt: to } } } },
      include: { days: { orderBy: { date: "asc" } }, locationRef: true, series: { include: { series: true } }, team: true },
    }),
    seriesOverview(year),
    prisma.crewTeam.findMany({ where: { active: true }, include: { site: true, members: { select: { name: true } } } }),
    withStaff ? prisma.user.findMany({ where: { active: true, role: { not: "ADMIN" }, city: { not: null } }, select: { id: true, name: true, zip: true, city: true, country: true, teams: { select: { name: true, color: true }, take: 1 } } }) : [],
  ]);
  const bq = (b: (typeof bookings)[number]) => (b.locationRef ? [b.locationRef.street, [b.locationRef.zip, b.locationRef.city].filter(Boolean).join(" "), b.locationRef.country].filter(Boolean).join(", ") : b.eventLocation);
  const sq = (u: (typeof staff)[number]) => [[u.zip, u.city].filter(Boolean).join(" "), u.country].filter(Boolean).join(", ");
  const tq = (t: (typeof teams)[number]) => t.base || (t.site ? [t.site.street, [t.site.zip, t.site.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "");
  const open = overview.filter((e) => !e.job);
  const queries = [...bookings.map(bq), ...open.map((e) => e.place), ...teams.map((t) => tq(t)), ...staff.map(sq)];
  const { points, pending } = await geocodeMany(queries);
  const out: import("@/app/backoffice/karte/MapView").MapPoint[] = [];
  const missing: string[] = [];
  for (const b of bookings) {
    const p = lookup(points, bq(b));
    if (!p) { missing.push(`#${b.number} ${b.eventName}: ${bq(b)}`); continue; }
    const order = isOrder(b.status);
    out.push({ id: b.id, layer: order ? "auftrag" : "anfrage", ...p, title: `#${b.number} ${b.eventName}`, sub: `${b.days[0] ? day(b.days[0].date) : ""} · ${STATUS_LABEL[b.status]}${b.team ? ` · ${b.team.name}` : ""}`, href: `/backoffice/anfragen/${b.id}`, color: order ? "#16a34a" : "#f59e0b", series: b.series.map((s) => s.series.code) });
  }
  for (const e of open) {
    const p = lookup(points, e.place);
    if (!p) { missing.push(`${e.series.code} ${e.name}: ${e.place}`); continue; }
    out.push({ id: e.id, layer: "termin", ...p, title: `${e.series.code} · ${e.name}`, sub: `${day(e.date)} · ${e.place} · kein Auftrag`, href: `/backoffice/termine?jahr=${year}`, color: "#9ca3af", series: [e.series.code] });
  }
  for (const t of teams) {
    const place = tq(t);
    const p = place ? lookup(points, place) : null;
    if (!p) { if (place) missing.push(`Team ${t.name}: ${place}`); continue; }
    out.push({ id: t.id, layer: "team", ...p, title: t.name, sub: [place, t.members.map((m) => m.name).join(", ")].filter(Boolean).join(" · "), href: "/backoffice/teams", color: t.color });
  }
  for (const u of staff) {
    const p = lookup(points, sq(u));
    if (!p) continue;
    out.push({ id: u.id, layer: "personal", ...p, title: u.name, sub: [sq(u), u.teams[0]?.name].filter(Boolean).join(" · "), href: `/backoffice/personal/${u.id}`, color: u.teams[0]?.color ?? "#a855f7" });
  }
  return { points: out, pending, missing };
}
