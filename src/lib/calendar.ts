import "server-only";
import type { CalendarEvent, CalendarGroup, User } from "@prisma/client";
import { prisma } from "./db";
import { permsOf } from "./gate";
import { STATUS_LABEL } from "./labels";
import { isOrder, seriesOverview } from "./mapdata";
import { rank } from "./perms";
import { CAL_VIEWS, SERIES_KEY, type CalView } from "./calendarShared";

export type CalItem = {
  key: string;
  kind: "job" | "time" | "series" | "event" | "blocked";
  title: string;
  date: Date;
  endDate: Date; // letzter Tag (einschließlich)
  startTime?: string;
  endTime?: string;
  place?: string;
  sub?: string;
  notes?: string;
  color: string;
  own: boolean; // eigener Einsatz (zugesagt oder angefragt)
  tentative?: boolean; // noch nicht fest (Anfrage/Angebot, offene Personalanfrage)
  external?: boolean; // fremde Veranstaltung ohne eigenen Auftrag
  bookingId?: string;
  dayId?: string;
  staffRequestId?: string;
  eventId?: string;
  category: string;
  times?: { id: string; time: string; endTime?: string; label: string; note?: string }[];
  timeId?: string;
};

export const iso = (d: Date) => d.toISOString().slice(0, 10);
export const utcDay = (s: string) => new Date(s + "T00:00:00Z");
/** Heutiges Datum in Deutschland als UTC-Tag. */
export const todayDe = () => utcDay(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }));

export type CalPrefs = { view: CalView; hidden: string[] };
export function calendarPrefs(u: Pick<User, "calendarPrefs">): CalPrefs {
  const p = (u.calendarPrefs ?? {}) as Partial<CalPrefs>;
  return {
    view: CAL_VIEWS.some(([k]) => k === p.view) ? p.view! : "jobs",
    hidden: Array.isArray(p.hidden) ? p.hidden.filter((x) => typeof x === "string") : [],
  };
}

export const calendarGroups = () => prisma.calendarGroup.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });

/** Darf der Nutzer gemeinsame Termine aus dem Büro heraus pflegen (direkt oder mit Genehmigung)? */
export const isOfficeEditor = async (u: User) => rank((await permsOf(u)).jobs) >= rank("REQUEST");

/** Privat: nur der Besitzer. Gemeinsam: Büro, in Team-Gruppen auch, wer den Termin eingetragen hat. */
export function canEditEvent(e: CalendarEvent & { group: CalendarGroup | null }, userId: string, office: boolean) {
  if (!e.group) return e.userId === userId;
  return office || (e.group.teamCanAdd && e.userId === userId);
}

/** Alle Kalendereinträge eines Zeitraums, die dieser Nutzer sehen darf. */
export async function loadCalendar(user: User, o: { from: Date; to: Date; view: CalView; hidden?: string[]; group?: string }): Promise<CalItem[]> {
  const { from, to, view } = o;
  const all = view === "alle";
  const hidden = new Set(o.hidden ?? []);
  const seeJobs = all && (await permsOf(user)).jobs !== "NONE";
  const inRange = { gte: from, lte: to };
  const mine = { userId: user.id, status: { in: ["OFFEN" as const, "ZUGESAGT" as const] } };

  const [days, times, events, blocked] = await Promise.all([
    prisma.bookingDay.findMany({
      where: { date: inRange, booking: { status: { not: "ABGESAGT" } }, ...(seeJobs ? {} : { staff: { some: { staffRequest: mine } } }) },
      include: { booking: { select: { id: true, number: true, eventName: true, eventLocation: true, status: true } }, staff: { where: { staffRequest: mine }, include: { staffRequest: true } } },
    }),
    prisma.bookingTime.findMany({ where: { date: inRange, booking: { staff: { some: { userId: user.id, status: "ZUGESAGT" } }, status: { not: "ABGESAGT" } } }, include: { booking: { select: { eventName: true, eventLocation: true } } }, orderBy: { time: "asc" } }),
    view === "jobs"
      ? []
      : prisma.calendarEvent.findMany({
          where: {
            date: { lte: to },
            AND: [
              { OR: [{ date: { gte: from } }, { endDate: { gte: from } }] },
              { OR: [{ groupId: null, userId: user.id }, { group: { active: true, ...(all ? {} : { external: false }) } }] },
            ],
          },
          include: { group: true },
        }),
    view === "jobs" ? [] : prisma.unavailability.findMany({ where: { userId: user.id, date: inRange } }),
  ]);

  const out: CalItem[] = [];
  for (const d of days) {
    const b = d.booking;
    const sr = (d.staff.find((s) => s.staffRequest.status === "ZUGESAGT") ?? d.staff[0])?.staffRequest;
    const open = sr?.status === "OFFEN";
    out.push({
      key: `job-${d.id}`, kind: "job", title: b.eventName, date: d.date, endDate: d.date, startTime: d.startTime, endTime: d.endTime, place: b.eventLocation,
      sub: sr ? `${sr.task}${open ? " · angefragt, bitte antworten" : ""}` : `#${b.number} ${STATUS_LABEL[b.status]}`,
      color: sr ? (open ? "#f59e0b" : "#10b981") : isOrder(b.status) ? "#eab308" : "#737373",
      own: !!sr, tentative: sr ? open : !isOrder(b.status), bookingId: b.id, dayId: d.id, staffRequestId: sr?.id, category: sr ? "Eigene Einsätze" : "Jobs",
      times: sr && !open ? times.filter((t) => t.bookingId === b.id && +t.date === +d.date).map((t) => ({ id: t.id, time: t.time, endTime: t.endTime ?? undefined, label: t.label, note: t.note ?? undefined })) : [],
    });
  }
  // Zeiten an Tagen ohne eigenen Einsatztag (z. B. Aufbau am Vortag) stehen als eigener Eintrag im Kalender
  const attached = new Set(out.flatMap((i) => (i.times ?? []).map((t) => t.id)));
  for (const t of times) {
    if (attached.has(t.id)) continue;
    out.push({ key: `time-${t.id}`, kind: "time", title: `${t.label} – ${t.booking.eventName}`, date: t.date, endDate: t.date, startTime: t.time, endTime: t.endTime ?? undefined, place: t.booking.eventLocation, notes: t.note ?? undefined, color: "#10b981", own: true, bookingId: t.bookingId, timeId: t.id, category: "Eigene Einsätze" });
  }
  for (const e of events) {
    if (e.groupId && hidden.has(e.groupId)) continue;
    out.push({
      key: `event-${e.id}`, kind: "event", title: e.title, date: e.date, endDate: e.endDate ?? e.date, startTime: e.startTime ?? undefined, endTime: e.endTime ?? undefined, place: e.place ?? undefined, notes: e.notes ?? undefined,
      sub: e.group?.name ?? "Privat, nur für dich", color: e.group?.color ?? "#94a3b8", own: false, external: e.group?.external, eventId: e.id, category: e.group?.name ?? "Privat",
    });
  }
  for (const u of blocked) out.push({ key: `blocked-${u.id}`, kind: "blocked", title: "Nicht verfügbar", date: u.date, endDate: u.date, sub: u.note ?? undefined, color: "#b91c1c", own: false, category: "Verfügbarkeit" });
  if (all && !hidden.has(SERIES_KEY)) {
    const visible = new Set(days.map((d) => d.bookingId));
    // Ein Jahr früher beginnen, damit Termine über den Jahreswechsel dabei sind
    const years = Array.from({ length: to.getUTCFullYear() - from.getUTCFullYear() + 2 }, (_, i) => from.getUTCFullYear() - 1 + i);
    for (const e of (await Promise.all(years.map(seriesOverview))).flat()) {
      const end = e.endDate && e.endDate > e.date ? e.endDate : e.date;
      if (e.date > to || end < from || (e.job && visible.has(e.job.id))) continue; // steht schon als Job im Kalender
      out.push({ key: `series-${e.id}`, kind: "series", title: `${e.series.code} · ${e.name}`, date: e.date, endDate: end, place: e.place, sub: "Serientermin", color: e.series.color, own: false, external: true, category: "Serientermine" });
    }
  }
  const items = o.group ? out.filter((i) => (o.group === SERIES_KEY ? i.kind === "series" : i.kind === "event" && events.some((e) => e.id === i.eventId && e.groupId === o.group))) : out;
  return items.sort((a, b) => +a.date - +b.date || Number(b.own) - Number(a.own) || (a.startTime ?? "").localeCompare(b.startTime ?? "") || a.title.localeCompare(b.title));
}
