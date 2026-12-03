import "server-only";
import type { User } from "@prisma/client";
import { prisma } from "./db";
import { visibleChannels } from "./access";

export async function markRead(userId: string, channelId: string) {
  await prisma.chatRead.upsert({ where: { userId_channelId: { userId, channelId } }, create: { userId, channelId }, update: { lastRead: new Date() } });
}

/** Ungelesene Nachrichten je Chat (Nachrichten anderer nach dem letzten Lesen). */
export async function unreadByChannel(u: User): Promise<Map<string, number>> {
  const [channels, reads] = await Promise.all([visibleChannels(u), prisma.chatRead.findMany({ where: { userId: u.id } })]);
  const last = new Map(reads.map((r) => [r.channelId, r.lastRead]));
  const out = new Map<string, number>();
  await Promise.all(
    channels.map(async (c) => {
      const n = await prisma.chatMessage.count({ where: { channelId: c.id, userId: { not: u.id }, createdAt: { gt: last.get(c.id) ?? u.createdAt } } });
      if (n) out.set(c.id, n);
    }),
  );
  return out;
}
