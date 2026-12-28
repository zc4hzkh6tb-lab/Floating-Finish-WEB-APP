import { NextResponse } from "next/server";
import { backupProblem } from "@/lib/backup";
import { prisma } from "@/lib/db";
import { sendPush } from "@/lib/push";
import { endOfToday } from "@/lib/tasks";

export const dynamic = "force-dynamic";

/** Täglich (Vercel Cron, siehe vercel.json): Push-Erinnerung für heute fällige und überfällige Wiedervorlagen. Braucht CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const problem = await backupProblem();
  if (problem) {
    const admins = await prisma.user.findMany({ where: { active: true, role: "ADMIN" }, select: { id: true } });
    await sendPush(admins.map((u) => u.id), { title: "Datensicherung prüfen", body: problem, url: "/backoffice/sicherung", tag: "sicherung" }).catch(() => null);
  }
  const tasks = await prisma.task.findMany({ where: { done: false, dueAt: { lte: endOfToday() }, remindedAt: null }, include: { booking: { select: { number: true } } } });
  if (!tasks.length) return NextResponse.json({ reminded: 0 });
  const office = (await prisma.user.findMany({ where: { active: true, role: { in: ["ADMIN", "PLANUNG"] } }, select: { id: true } })).map((u) => u.id);
  const byUser = new Map<string, typeof tasks>();
  for (const t of tasks) for (const u of t.assigneeId ? [t.assigneeId] : office) byUser.set(u, [...(byUser.get(u) ?? []), t]);
  for (const [u, list] of byUser) {
    await sendPush([u], { title: `${list.length} Wiedervorlage${list.length > 1 ? "n" : ""} fällig`, body: list.slice(0, 4).map((t) => `${t.booking ? `#${t.booking.number} ` : ""}${t.title}`).join(" · "), url: "/backoffice/aufgaben", tag: "aufgaben" }).catch(() => null);
  }
  await prisma.task.updateMany({ where: { id: { in: tasks.map((t) => t.id) } }, data: { remindedAt: new Date() } });
  return NextResponse.json({ reminded: tasks.length });
}
