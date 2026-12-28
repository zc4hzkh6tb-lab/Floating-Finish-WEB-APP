import Link from "next/link";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { todayDe } from "@/lib/calendar";
import { CHECKLIST_INCLUDE, CHECKLIST_STATUS, activeChecklists, checklistCount, ensureChecklists } from "@/lib/checklists";
import { fmtDay } from "@/lib/labels";
import { StatusBadge } from "../StatusBadge";
import { Page } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Checklisten" };

export default async function ChecklistenOverview() {
  await requireArea("jobs");
  // Offene Aufträge, dazu durchgeführte der letzten 14 Tage (Abbau nachhaken)
  const where = { OR: [{ status: { in: CHECKLIST_STATUS } }, { status: "DURCHGEFUEHRT" as const, days: { some: { date: { gte: new Date(+todayDe() - 14 * 86400000) } } } }] };
  await ensureChecklists(where);
  const jobs = await prisma.bookingRequest.findMany({
    where,
    select: { id: true, number: true, eventName: true, status: true, days: { orderBy: { date: "asc" }, take: 1 }, staff: { select: { userId: true, status: true, user: { select: { name: true } } } }, checklists: CHECKLIST_INCLUDE },
  });
  jobs.sort((a, b) => (a.days[0] ? +a.days[0].date : Infinity) - (b.days[0] ? +b.days[0].date : Infinity));
  return (
    <Page title="Checklisten" intro="Stand der Checklisten in allen Aufträgen. Das Team hakt in der Team-App ab. Welche Listen es gibt, legst du unter „Vorlagen“ fest.">
      {jobs.length === 0 && <p className="text-sm text-neutral-500">Gerade gibt es keinen Auftrag. Checklisten erscheinen, sobald aus einer Anfrage ein Auftrag wird.</p>}
      {jobs.map((b) => {
        const lists = activeChecklists(b.checklists, b.staff);
        const { done, total } = checklistCount(lists);
        return (
          <Link key={b.id} href={`/backoffice/anfragen/${b.id}?tab=checklisten`} className="block rounded-xl border border-neutral-700 p-4 hover:border-amber-500">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-semibold">#{b.number} {b.eventName}</span>
              <StatusBadge status={b.status} />
              <span className="text-sm text-neutral-400">{b.days[0] ? fmtDay(b.days[0].date) : "ohne Termin"}</span>
              <span className={`text-sm sm:ml-auto ${total && done === total ? "text-emerald-300" : "text-amber-300"}`}>{total ? (done === total ? "✓ alles erledigt" : `${done} von ${total} erledigt`) : "keine Checkliste"}</span>
            </div>
            {total > 0 && <div className="mt-2 h-1.5 overflow-hidden rounded bg-neutral-800"><div className="h-full bg-emerald-500" style={{ width: `${(done / total) * 100}%` }} /></div>}
            <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
              {lists.map((c) => {
                const n = checklistCount([c]);
                const ready = n.total > 0 && n.done === n.total;
                const who = c.userId && b.staff.find((s) => s.userId === c.userId)?.user.name;
                return <span key={c.id} className={`rounded px-2 py-1 ${ready ? "bg-emerald-600/30 text-emerald-200" : n.done ? "bg-amber-600/30 text-amber-200" : "bg-neutral-800 text-neutral-300"}`}>{who ? `${who}: ` : ""}{c.name} {n.done}/{n.total}</span>;
              })}
            </div>
          </Link>
        );
      })}
    </Page>
  );
}
