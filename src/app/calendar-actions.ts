"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { calendarPrefs, canEditEvent, iso } from "@/lib/calendar";
import { CAL_VIEWS } from "@/lib/calendarShared";
import { parseDay, parseEventRows } from "@/lib/eventRows";
import { gate } from "@/lib/gate";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const time = (v: string) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null);
const base = (f: FormData) => (s(f, "base") === "/backoffice" ? "/backoffice" : "/app");
const refresh = () => {
  revalidatePath("/app");
  revalidatePath("/app/kalender");
  revalidatePath("/backoffice/kalender");
};

/** Anzeige merken: welche Termine und welche Gruppen ausgeblendet sind. Gilt für App und Backoffice. */
export async function setCalendarPrefs(p: { view?: string; hidden?: string[] }) {
  const user = await requireUser();
  const cur = calendarPrefs(user);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      calendarPrefs: {
        view: CAL_VIEWS.find(([k]) => k === p.view)?.[0] ?? cur.view,
        hidden: Array.isArray(p.hidden) ? p.hidden.filter((x) => typeof x === "string").slice(0, 200) : cur.hidden,
      },
    },
  });
  refresh();
}

/** Termin anlegen oder ändern. Ohne Gruppe privat, mit Gruppe für alle. Privat und gemeinsam lassen sich nachträglich nicht tauschen. */
export async function saveCalendarEvent(f: FormData) {
  const user = await requireUser();
  const id = s(f, "id");
  const old = id ? await prisma.calendarEvent.findUnique({ where: { id }, include: { group: true } }) : null;
  if (id && !old) return;
  const groupId = s(f, "groupId") || null;
  if (old && !old.groupId !== !groupId) return;
  const group = groupId ? await prisma.calendarGroup.findFirst({ where: { id: groupId, active: true } }) : null;
  if (groupId && !group) return;
  if (!group) {
    if (old && old.userId !== user.id) return;
  } else if (!group.teamCanAdd || (old && !canEditEvent(old, user.id, false))) {
    if (user.role === "TEAM") return;
    await gate("jobs", "calendar.saveCalendarEvent", "Kalendertermin speichern", f);
  }
  const date = parseDay(s(f, "date"));
  const title = s(f, "title");
  if (!date || !title) return;
  const end = parseDay(s(f, "endDate"));
  const startTime = time(s(f, "startTime"));
  const data = { title, date, endDate: end && end > date ? end : null, startTime, endTime: startTime ? time(s(f, "endTime")) : null, place: s(f, "place") || null, notes: s(f, "notes") || null, groupId };
  if (id) await prisma.calendarEvent.update({ where: { id }, data });
  else await prisma.calendarEvent.create({ data: { ...data, userId: user.id } });
  refresh();
  redirect(`${base(f)}/kalender?monat=${iso(date).slice(0, 7)}&tag=${iso(date)}`);
}

export async function deleteCalendarEvent(f: FormData) {
  const user = await requireUser();
  const old = await prisma.calendarEvent.findUnique({ where: { id: s(f, "id") }, include: { group: true } });
  if (!old) return;
  if (!canEditEvent(old, user.id, false)) {
    if (!old.group || user.role === "TEAM") return;
    await gate("jobs", "calendar.deleteCalendarEvent", `Kalendertermin löschen: ${old.title}`, f);
  }
  await prisma.calendarEvent.delete({ where: { id: old.id } });
  refresh();
  redirect(`${base(f)}/kalender?monat=${iso(old.date).slice(0, 7)}`);
}

/** Mehrere Termine auf einmal in eine Gruppe übernehmen. Schon vorhandene (gleicher Tag und Name) werden übersprungen. */
export async function importCalendarEvents(f: FormData) {
  await gate("jobs", "calendar.importCalendarEvents", "Kalendertermine importieren", f);
  const user = await requireUser();
  const group = await prisma.calendarGroup.findUnique({ where: { id: s(f, "groupId") } });
  if (!group) return;
  const rows = parseEventRows(s(f, "rows"));
  const key = (d: Date, n: string) => `${iso(d)}|${n.toLowerCase()}`;
  const seen = new Set((await prisma.calendarEvent.findMany({ where: { groupId: group.id }, select: { date: true, title: true } })).map((e) => key(e.date, e.title)));
  const data = rows
    .filter((r) => { const k = key(r.date, r.name); if (seen.has(k)) return false; seen.add(k); return true; })
    .map((r) => ({ title: r.name, date: r.date, endDate: r.endDate, place: r.place || null, groupId: group.id, userId: user.id }));
  if (data.length) await prisma.calendarEvent.createMany({ data });
  refresh();
  const lines = s(f, "rows").split("\n").filter((l) => l.trim()).length;
  redirect(`/backoffice/kalender?import=${data.length}&doppelt=${rows.length - data.length}&unlesbar=${lines - rows.length}${data[0] ? `&monat=${iso(data[0].date).slice(0, 7)}` : ""}`);
}
