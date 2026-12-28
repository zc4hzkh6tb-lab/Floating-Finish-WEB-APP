"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { safeNext } from "@/lib/notice";
import { loadNotice, noticeDue } from "@/lib/noticeDb";

export async function confirmNotice(f: FormData) {
  const user = await requireUser();
  const next = safeNext(f.get("next"));
  const { content, version } = await loadNotice();
  // Gilt nur für genau den Text, der angezeigt wurde. Wurde er inzwischen geändert, erscheint der neue.
  if (f.get("accept") !== "on" || f.get("version") !== version) redirect(`/hinweis?next=${encodeURIComponent(next)}`);
  if (await noticeDue(user)) await prisma.noticeConfirmation.create({ data: { userId: user.id, userName: user.name, version, content } });
  redirect(next);
}
