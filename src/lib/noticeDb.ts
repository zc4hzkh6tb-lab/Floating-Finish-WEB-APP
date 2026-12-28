import "server-only";
import { createHash } from "node:crypto";
import { cache } from "react";
import type { User } from "@prisma/client";
import { prisma } from "./db";
import { employmentOf } from "./employment";
import { cleanNotice, nextDue, type Notice, type NoticeContent } from "./notice";
import { getSettings } from "./settings";

export const NOTICE_KEY = "app_hinweis";

/** Einstellungen, angezeigter Wortlaut (Platzhalter ersetzt) und dessen Prüfsumme. */
export const loadNotice = cache(async (): Promise<{ notice: Notice; content: NoticeContent; version: string }> => {
  const [row, s] = await Promise.all([prisma.setting.findUnique({ where: { key: NOTICE_KEY } }), getSettings()]);
  let raw: unknown = null;
  try {
    raw = row && JSON.parse(row.value);
  } catch {}
  const notice = cleanNotice(raw);
  const fill = (t: string) => t.replaceAll("{firma}", s.firma_name);
  const content = { title: fill(notice.title), text: fill(notice.text), check: fill(notice.check) };
  return { notice, content, version: createHash("sha256").update(JSON.stringify([content.title, content.text, content.check])).digest("hex").slice(0, 16) };
});

/** Muss die Person den Hinweis jetzt bestätigen? Fällig beim ersten Mal, nach Ablauf des Abstands und nach einer Textänderung. */
export const noticeDue = cache(async (user: Pick<User, "id" | "employment">): Promise<boolean> => {
  const kind = employmentOf(user.employment);
  if (!kind) return false;
  const { notice, version } = await loadNotice();
  if (!notice.active || !notice.kinds.includes(kind)) return false;
  const last = await prisma.noticeConfirmation.findFirst({ where: { userId: user.id, version }, orderBy: { confirmedAt: "desc" }, select: { confirmedAt: true } });
  return !last || nextDue(last.confirmedAt, notice.days) <= new Date();
});
