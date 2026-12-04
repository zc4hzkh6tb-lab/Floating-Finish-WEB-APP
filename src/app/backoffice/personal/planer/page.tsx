import Link from "next/link";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { crewBusy } from "@/lib/crew";
import { Page } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Crew-Planer" };

const DAYS = 28;

export default async function CrewPlanner({ searchParams }: { searchParams: Promise<{ von?: string }> }) {
  await requireArea("personal", "VIEW");
  const { von } = await searchParams;
  const start = von && /^\d{4}-\d{2}-\d{2}$/.test(von) ? new Date(von + "T00:00:00Z") : new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  const dates = Array.from({ length: DAYS }, (_, i) => new Date(+start + i * 864e5));
  const end = dates[dates.length - 1];
  const [users, busy, events] = await Promise.all([
    prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" }, include: { positions: { select: { name: true } } } }),
    crewBusy(start, end),
    prisma.bookingDay.findMany({ where: { date: { gte: start, lte: end }, booking: { status: { not: "ABGESAGT" } } }, select: { date: true, booking: { select: { number: true } } } }),
  ]);
  const jobsOn = (d: Date) => events.filter((e) => +e.date === +d).map((e) => e.booking.number);
  const shift = (n: number) => new Date(+start + n * 864e5).toISOString().slice(0, 10);
  return (
    <Page
      title="Crew-Planer"
      intro="Wer ist wann gebucht, angefragt oder nicht verfügbar? Nicht verfügbare Tage tragen die Leute selbst in der Team-App unter „Verfügbarkeit“ ein."
      actions={<div className="flex gap-2"><Link href={`?von=${shift(-DAYS)}`} className="btn-ghost">← früher</Link><Link href="?" className="btn-ghost">heute</Link><Link href={`?von=${shift(DAYS)}`} className="btn-ghost">später →</Link></div>}
    >
      <div className="flex flex-wrap gap-3 text-xs">
        <span><span className="inline-block size-3 rounded bg-emerald-600 align-middle" /> zugesagt</span>
        <span><span className="inline-block size-3 rounded bg-amber-500 align-middle" /> angefragt</span>
        <span><span className="inline-block size-3 rounded bg-red-700 align-middle" /> nicht verfügbar</span>
        <span><span className="inline-block size-3 rounded border border-red-500 align-middle" /> Konflikt</span>
      </div>
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="text-xs">
          <thead className="bg-neutral-900 text-neutral-400">
            <tr>
              <th className="sticky left-0 z-10 bg-neutral-900 p-2 text-left">Person</th>
              {dates.map((d) => {
                const we = d.getUTCDay() === 0 || d.getUTCDay() === 6;
                const jobs = jobsOn(d);
                return (
                  <th key={+d} className={`min-w-9 p-1 text-center font-normal ${we ? "bg-neutral-800/60" : ""}`}>
                    <div>{d.toLocaleDateString("de-DE", { weekday: "short", timeZone: "UTC" }).slice(0, 2)}</div>
                    <div className="font-semibold text-neutral-200">{d.getUTCDate()}.</div>
                    {jobs.length > 0 && <div className="text-[9px] text-amber-400">#{jobs.join(",")}</div>}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-neutral-800">
                <td className="sticky left-0 z-10 whitespace-nowrap bg-neutral-950 p-2">
                  <Link href={`/backoffice/personal/${u.id}`} className="hover:text-amber-400">{u.name}</Link>
                  {u.positions.length > 0 && <div className="text-[10px] text-neutral-500">{u.positions.map((p) => p.name).join(", ")}</div>}
                </td>
                {dates.map((d) => {
                  const c = busy.get(u.id, d);
                  const conflict = !!c && (c.jobs.length > 1 || (!!c.blocked && c.jobs.length > 0));
                  const conf = c?.jobs.find((j) => j.confirmed);
                  const bg = c?.blocked && !c.jobs.length ? "bg-red-700/70" : conf ? "bg-emerald-600/80" : c?.jobs.length ? "bg-amber-500/70 text-black" : "";
                  const title = [c?.blocked ? `nicht verfügbar: ${c.blocked}` : "", ...(c?.jobs.map((j) => `#${j.number} ${j.name} – ${j.task} (${j.confirmed ? "zugesagt" : "angefragt"})`) ?? [])].filter(Boolean).join("\n");
                  return (
                    <td key={+d} title={title} className={`h-9 border-l border-neutral-800/60 text-center ${bg} ${conflict ? "outline outline-2 -outline-offset-2 outline-red-500" : ""}`}>
                      {c?.jobs[0] ? <Link href={`/backoffice/anfragen/${c.jobs[0].id}?tab=personal`} className="block text-[10px] font-semibold">{c.jobs[0].number}</Link> : c?.blocked ? "✕" : ""}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Page>
  );
}
