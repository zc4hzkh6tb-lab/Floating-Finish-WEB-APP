import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { PinButton } from "../Favorites";
import { TASK_INCLUDE, TaskList } from "./TaskList";

export const dynamic = "force-dynamic";
export const metadata = { title: "Wiedervorlagen" };

/** Alle Wiedervorlagen/Aufgaben: meine, alle offenen, erledigte. */
export default async function TasksPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const { user } = await requireArea("jobs");
  const f = (await searchParams).f ?? "meine";
  const where: Prisma.TaskWhereInput = f === "erledigt" ? { done: true } : f === "alle" ? { done: false } : { done: false, OR: [{ assigneeId: user.id }, { assigneeId: null }] };
  const [tasks, jobs] = await Promise.all([
    prisma.task.findMany({ where, include: TASK_INCLUDE, orderBy: f === "erledigt" ? { doneAt: "desc" } : { dueAt: "asc" }, take: 300 }),
    prisma.bookingRequest.findMany({ where: { status: { notIn: ["ABGESAGT", "ABGERECHNET"] } }, orderBy: { number: "desc" }, select: { id: true, number: true, eventName: true }, take: 200 }),
  ]);
  const tab = (k: string, l: string) => <Link href={`/backoffice/aufgaben?f=${k}`} className={`rounded-full px-3 py-1 text-sm ${f === k ? "bg-amber-500 text-black" : "border border-neutral-700"}`}>{l}</Link>;
  return (
    <div className="mx-auto max-w-4xl space-y-4 px-4 py-5 lg:p-6">
      <h1 className="flex items-center gap-1 text-2xl font-bold">Wiedervorlagen & Aufgaben<PinButton title="Wiedervorlagen" /></h1>
      <p className="text-sm text-neutral-400">Nach dem Versenden eines Angebots wird automatisch eine Wiedervorlage zum Nachfassen angelegt (Tage in den Einstellungen). Fällige Aufgaben erscheinen im Menü und werden morgens per Push erinnert.</p>
      <div className="flex gap-2">{tab("meine", "Meine offenen")}{tab("alle", "Alle offenen")}{tab("erledigt", "Erledigt")}</div>
      <TaskList tasks={tasks} showJob jobs={jobs} />
    </div>
  );
}
