import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { berlinToday, endOfToday } from "@/lib/tasks";
import { deleteTask, saveTask, snoozeTask, toggleTask } from "../task-actions";

export const TASK_INCLUDE = { assignee: { select: { name: true } }, booking: { select: { id: true, number: true, eventName: true } } } satisfies Prisma.TaskInclude;
type T = Prisma.TaskGetPayload<{ include: typeof TASK_INCLUDE }>;

const fmt = (d: Date) => d.toLocaleString("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Liste von Wiedervorlagen mit Abhaken, Verschieben (+1/+3/+7 Tage), Löschen und Anlegen. */
export async function TaskList({ tasks, bookingId, showJob, jobs }: { tasks: T[]; bookingId?: string; showJob?: boolean; jobs?: { id: string; number: number; eventName: string }[] }) {
  const users = await prisma.user.findMany({ where: { active: true, role: { in: ["ADMIN", "PLANUNG"] } }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  const eod = endOfToday();
  const now = new Date();
  return (
    <div className="space-y-2">
      <form action={saveTask} className="flex flex-wrap items-center gap-1.5 rounded-lg border border-neutral-800 p-2 text-sm">
        {bookingId ? <input type="hidden" name="bookingId" value={bookingId} /> : jobs && (
          <select name="bookingId" className="input !w-auto !py-1 text-xs"><option value="">ohne Job</option>{jobs.map((j) => <option key={j.id} value={j.id}>#{j.number} {j.eventName}</option>)}</select>
        )}
        <input name="title" required placeholder="Wiedervorlage, z. B. „Veranstalter wegen Strom anrufen“" className="input min-w-48 flex-1 !py-1" />
        <input name="dueDate" type="date" required defaultValue={berlinToday(1)} className="input !w-auto !py-1" />
        <input name="dueTime" type="time" defaultValue="09:00" className="input !w-24 !py-1" />
        <select name="assigneeId" className="input !w-auto !py-1 text-xs"><option value="">alle</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
        <button className="btn-ghost !py-1">＋ Anlegen</button>
      </form>
      <ul className="divide-y divide-neutral-900">
        {tasks.map((t) => {
          const over = !t.done && t.dueAt < now;
          const today = !t.done && !over && t.dueAt <= eod;
          return (
            <li key={t.id} className={`flex flex-wrap items-center gap-2 py-2 text-sm ${t.done ? "opacity-50" : ""}`}>
              <form action={toggleTask}><input type="hidden" name="taskId" value={t.id} /><button title={t.done ? "wieder öffnen" : "erledigt"} className={`h-5 w-5 rounded border text-xs ${t.done ? "border-emerald-600 bg-emerald-600 text-white" : "border-neutral-500"}`}>{t.done ? "✓" : ""}</button></form>
              <div className="min-w-0 flex-1">
                <div className={t.done ? "line-through" : ""}>{t.auto && <span className="mr-1 rounded bg-neutral-800 px-1 text-[10px] text-neutral-400">auto</span>}{t.title}</div>
                <div className="text-xs text-neutral-500">
                  <span className={over ? "font-semibold text-red-400" : today ? "font-semibold text-amber-400" : ""}>{over ? "überfällig · " : today ? "heute · " : ""}{fmt(t.dueAt)}</span>
                  {" · "}{t.assignee?.name ?? "alle"}
                  {showJob && t.booking && <> · <Link href={`/backoffice/anfragen/${t.booking.id}`} className="text-amber-400 hover:underline">#{t.booking.number} {t.booking.eventName}</Link></>}
                  {t.done && t.doneBy && <> · erledigt von {t.doneBy}</>}
                  {t.note && <> · {t.note}</>}
                </div>
              </div>
              {!t.done && [1, 3, 7].map((d) => (
                <form key={d} action={snoozeTask}><input type="hidden" name="taskId" value={t.id} /><input type="hidden" name="days" value={d} /><button className="rounded border border-neutral-700 px-1.5 text-xs text-neutral-400 hover:text-white" title={`um ${d} Tag(e) verschieben`}>+{d}T</button></form>
              ))}
              <form action={deleteTask}><input type="hidden" name="taskId" value={t.id} /><button className="px-1 text-xs text-red-400" title="löschen">×</button></form>
            </li>
          );
        })}
        {tasks.length === 0 && <li className="py-2 text-sm text-neutral-500">Keine Wiedervorlagen.</li>}
      </ul>
    </div>
  );
}
