"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { canSeeBooking, canSeeChannel, isBackoffice } from "@/lib/access";
import { channelMembers, sendPush } from "@/lib/push";
import { markRead } from "@/lib/chat";

export async function sendMessage(channelId: string, text: string) {
  const u = await requireUser();
  const t = text.trim().slice(0, 4000);
  if (!t || !(await canSeeChannel(u, channelId))) return;
  await prisma.chatMessage.create({ data: { channelId, userId: u.id, text: t } });
  await markRead(u.id, channelId);
  revalidatePath(`/app/chat/${channelId}`);
  const ch = await prisma.chatChannel.findUnique({ where: { id: channelId }, select: { name: true } });
  const to = (await channelMembers(channelId)).filter((id) => id !== u.id);
  await sendPush(to, { title: `${ch?.name ?? "Chat"}`, body: `${u.name.split(" ")[0]}: ${t.slice(0, 140)}`, url: `/app/chat/${channelId}`, tag: `chat-${channelId}` }).catch(() => null);
}

export async function createChannel(f: FormData) {
  const u = await requireUser();
  const name = String(f.get("name") ?? "").trim();
  if (!isBackoffice(u) || !name) return;
  const ch = await prisma.chatChannel.create({ data: { name } });
  redirect(`/app/chat/${ch.id}`);
}

export async function toggleChecklistItem(f: FormData) {
  const u = await requireUser();
  const item = await prisma.checklistItem.findUnique({ where: { id: String(f.get("itemId")) }, include: { checklist: true } });
  if (!item || !(await canSeeBooking(u, item.checklist.bookingId))) return;
  // Persönliche Listen hakt nur die Person selbst oder das Büro ab
  if (item.checklist.userId && item.checklist.userId !== u.id && !isBackoffice(u)) return;
  const done = f.has("done") ? f.get("done") === "1" : !item.done;
  if (done === item.done) return;
  await prisma.checklistItem.update({ where: { id: item.id }, data: { done, doneBy: done ? u.name : null, doneAt: done ? new Date() : null } });
  revalidatePath(`/app/projekt/${item.checklist.bookingId}`);
  revalidatePath("/app/checklisten");
  revalidatePath(`/backoffice/anfragen/${item.checklist.bookingId}`);
}

export async function toggleMaterialPacked(f: FormData) {
  const u = await requireUser();
  const m = await prisma.materialItem.findUnique({ where: { id: String(f.get("itemId")) } });
  if (!m || !(await canSeeBooking(u, m.bookingId))) return;
  await prisma.materialItem.update({ where: { id: m.id }, data: { packed: !m.packed } });
  revalidatePath(`/app/projekt/${m.bookingId}`);
  revalidatePath(`/backoffice/anfragen/${m.bookingId}`);
}


export async function savePushSub(sub: { endpoint: string; p256dh: string; auth: string }) {
  const u = await requireUser();
  if (!sub.endpoint?.startsWith("https://")) return;
  await prisma.pushSub.upsert({ where: { endpoint: sub.endpoint }, create: { ...sub, userId: u.id }, update: { ...sub, userId: u.id } });
}

export async function removePushSub(endpoint: string) {
  const u = await requireUser();
  await prisma.pushSub.deleteMany({ where: { endpoint, userId: u.id } });
}

// ---------- Notizen ----------
export async function saveNote(f: FormData) {
  const u = await requireUser();
  const id = String(f.get("id") ?? "");
  const text = String(f.get("text") ?? "").trim().slice(0, 5000);
  const bookingId = String(f.get("bookingId") ?? "") || null;
  if (bookingId && !(await canSeeBooking(u, bookingId))) return;
  const shared = f.get("shared") === "on";
  if (id) {
    const n = await prisma.note.findUnique({ where: { id } });
    if (!n || n.userId !== u.id) return;
    if (!text) await prisma.note.delete({ where: { id } });
    else await prisma.note.update({ where: { id }, data: { text, shared } });
  } else if (text) await prisma.note.create({ data: { userId: u.id, bookingId, text, shared } });
  revalidatePath("/app/notizen");
  if (bookingId) revalidatePath(`/app/projekt/${bookingId}`);
}

export async function deleteNote(f: FormData) {
  const u = await requireUser();
  const n = await prisma.note.findUnique({ where: { id: String(f.get("id")) } });
  if (!n || n.userId !== u.id) return;
  await prisma.note.delete({ where: { id: n.id } });
  revalidatePath("/app/notizen");
  if (n.bookingId) revalidatePath(`/app/projekt/${n.bookingId}`);
}

/** Eigene Verfügbarkeit: Tag sperren oder wieder freigeben. */
export async function toggleUnavailable(f: FormData) {
  const u = await requireUser();
  const d = String(f.get("date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
  const date = new Date(d + "T00:00:00Z");
  const ex = await prisma.unavailability.findUnique({ where: { userId_date: { userId: u.id, date } } });
  if (ex) await prisma.unavailability.delete({ where: { id: ex.id } });
  else await prisma.unavailability.create({ data: { userId: u.id, date, note: String(f.get("note") ?? "").trim() || null } });
  revalidatePath("/app/verfuegbarkeit");
}
