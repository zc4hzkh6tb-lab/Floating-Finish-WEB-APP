import "server-only";
import webpush from "web-push";
import { prisma } from "./db";

/** Web-Push ist aktiv, wenn VAPID-Schlüssel als Umgebungsvariablen gesetzt sind. */
export const pushPublicKey = () => process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY || "";
export const pushEnabled = () => !!(pushPublicKey() && process.env.VAPID_PRIVATE_KEY);

let ready = false;
function init() {
  if (ready || !pushEnabled()) return ready;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:noreply@example.com", pushPublicKey(), process.env.VAPID_PRIVATE_KEY!);
  ready = true;
  return true;
}

/** ttl: so viele Sekunden wird zugestellt, wenn das Handy gerade offline ist. */
export async function sendPush(userIds: string[], payload: { title: string; body: string; url: string; tag?: string }, ttl = 3600) {
  if (!userIds.length || !init()) return;
  const subs = await prisma.pushSub.findMany({ where: { userId: { in: userIds } } });
  await Promise.all(
    subs.map((s) =>
      webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: ttl }).catch(async (e: { statusCode?: number }) => {
        if (e.statusCode === 404 || e.statusCode === 410) await prisma.pushSub.delete({ where: { id: s.id } }).catch(() => null);
      }),
    ),
  );
}

/** Wer bekommt Nachrichten eines Chats? Projekt-Chat: angefragtes Team + Bearbeiter. Allgemeiner Chat: alle aktiven Nutzer. */
export async function channelMembers(channelId: string): Promise<string[]> {
  const ch = await prisma.chatChannel.findUnique({ where: { id: channelId }, include: { booking: { select: { ownerId: true, staff: { where: { status: { in: ["OFFEN", "ZUGESAGT"] } }, select: { userId: true } } } } } });
  if (!ch) return [];
  if (ch.booking) return [...new Set([...ch.booking.staff.map((s) => s.userId), ...(ch.booking.ownerId ? [ch.booking.ownerId] : [])])];
  return (await prisma.user.findMany({ where: { active: true, loginEnabled: true }, select: { id: true } })).map((u) => u.id);
}
