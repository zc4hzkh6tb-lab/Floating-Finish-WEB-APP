"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireBackoffice } from "@/lib/auth";
import { gate } from "@/lib/gate";
import { berlin, berlinToday } from "@/lib/tasks";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
function due(f: FormData) {
  const d = s(f, "dueDate");
  if (!d) return null;
  return berlin(d, s(f, "dueTime") || "09:00");
}
function refresh(bookingId: string | null) {
  revalidatePath("/backoffice/aufgaben");
  if (bookingId) revalidatePath(`/backoffice/anfragen/${bookingId}`);
  revalidatePath("/backoffice", "layout");
}

export async function saveTask(f: FormData) {
  await gate("jobs", "task.saveTask", "Aufgabe speichern", f);
  const user = await requireBackoffice();
  const id = s(f, "taskId");
  const title = s(f, "title");
  const dueAt = due(f);
  if (!title || !dueAt) return;
  const data = { title: title.slice(0, 300), note: s(f, "note") || null, dueAt, assigneeId: s(f, "assigneeId") || null, bookingId: s(f, "bookingId") || null, remindedAt: null };
  const t = id ? await prisma.task.update({ where: { id }, data }) : await prisma.task.create({ data: { ...data, createdBy: user.name } });
  refresh(t.bookingId);
}

export async function toggleTask(f: FormData) {
  await gate("jobs", "task.toggleTask", "Aufgabe abhaken", f);
  const user = await requireBackoffice();
  const t = await prisma.task.findUniqueOrThrow({ where: { id: s(f, "taskId") } });
  await prisma.task.update({ where: { id: t.id }, data: t.done ? { done: false, doneAt: null, doneBy: null } : { done: true, doneAt: new Date(), doneBy: user.name } });
  if (!t.done && t.bookingId) await prisma.bookingEvent.create({ data: { bookingId: t.bookingId, text: `Aufgabe erledigt: ${t.title}`, actor: user.name } });
  refresh(t.bookingId);
}

/** Wiedervorlage um n Tage verschieben. */
export async function snoozeTask(f: FormData) {
  await gate("jobs", "task.snoozeTask", "Aufgabe verschieben", f);
  await requireBackoffice();
  const t = await prisma.task.findUniqueOrThrow({ where: { id: s(f, "taskId") } });
  const days = Math.max(1, parseInt(s(f, "days"), 10) || 1);
  // überfällig: ab heute rechnen, Uhrzeit beibehalten
  const time = t.dueAt.toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  const base = t.dueAt > new Date() ? t.dueAt : berlin(berlinToday(), time);
  await prisma.task.update({ where: { id: t.id }, data: { dueAt: new Date(base.getTime() + days * 864e5), remindedAt: null } });
  refresh(t.bookingId);
}

export async function deleteTask(f: FormData) {
  await gate("jobs", "task.deleteTask", "Aufgabe löschen", f);
  await requireBackoffice();
  const t = await prisma.task.delete({ where: { id: s(f, "taskId") } });
  refresh(t.bookingId);
}
