import { requireArea } from "@/lib/gate";
import Link from "next/link";
import type { BookingStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { STAGES, STATUS_BAR, fmtDay } from "@/lib/labels";
import { StatusBadge } from "./StatusBadge";
import { RowLink } from "./RowLink";
import { Progress, jobSteps } from "./Progress";

export const dynamic = "force-dynamic";
export const metadata = { title: "Jobs" };

export default async function JobsPage({ searchParams }: { searchParams: Promise<{ phase?: string; q?: string; mine?: string; team?: string }> }) {
  await requireArea("jobs");
  const sp = await searchParams;
  const stage = STAGES.find(([k]) => k === sp.phase);
  const where: Prisma.BookingRequestWhereInput = {
    ...(sp.q ? { OR: [{ eventName: { contains: sp.q, mode: "insensitive" } }, { organizer: { contains: sp.q, mode: "insensitive" } }, { eventLocation: { contains: sp.q, mode: "insensitive" } }] } : {}),
    ...(sp.team ? { teamId: sp.team } : {}),
  };
  const [all, teams, users] = await Promise.all([
    prisma.bookingRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        days: { orderBy: { date: "asc" } },
        package: true,
        series: { include: { series: true } },
        owner: true,
        team: true,
        offers: { select: { status: true } },
        documents: { select: { type: true } },
        staff: { select: { status: true } },
        plans: { select: { id: true } },
        materials: { select: { packed: true } },
      },
    }),
    prisma.crewTeam.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.user.findMany({ where: { role: { in: ["ADMIN", "PLANUNG"] }, active: true }, orderBy: { name: "asc" } }),
  ]);
  const filtered = all.filter((b) => (!stage || (stage[2] as readonly BookingStatus[]).includes(b.status)) && (!sp.mine || b.ownerId === sp.mine));
  const link = (p: Record<string, string | undefined>) => {
    const q = new URLSearchParams(Object.entries({ phase: sp.phase, q: sp.q, mine: sp.mine, team: sp.team, ...p }).filter(([, v]) => v) as [string, string][]);
    return `/backoffice?${q}`;
  };
  const tab = (active: boolean) => `rounded-full border px-3 py-1 text-sm ${active ? "border-amber-500 bg-amber-500 font-semibold text-black" : "border-neutral-700 text-neutral-300 hover:border-neutral-500"}`;
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Jobs</h1>
        <Link href="/backoffice/schnellanfrage" className="btn-primary !py-2 text-sm">+ Neue Anfrage</Link>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={link({ phase: undefined })} className={tab(!stage)}>Alle <span className="opacity-60">{all.length}</span></Link>
        {STAGES.map(([k, l, sts]) => (
          <Link key={k} href={link({ phase: k })} className={tab(stage?.[0] === k)}>
            {l} <span className="opacity-60">{all.filter((b) => (sts as readonly BookingStatus[]).includes(b.status)).length}</span>
          </Link>
        ))}
      </div>
      <form className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        {sp.phase && <input type="hidden" name="phase" value={sp.phase} />}
        <input name="q" defaultValue={sp.q} placeholder="Suche: VA, Veranstalter, Ort" className="input !w-64" />
        <select name="mine" defaultValue={sp.mine ?? ""} className="input !w-auto"><option value="">alle Bearbeiter</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
        <select name="team" defaultValue={sp.team ?? ""} className="input !w-auto"><option value="">alle Teams</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        <button className="btn-ghost">Filtern</button>
      </form>
      <div className="mt-4 overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-neutral-900 text-xs text-neutral-400">
            <tr><th className="p-3">Nr.</th><th className="p-3">Veranstaltung</th><th className="p-3">Termin</th><th className="p-3">Serie</th><th className="p-3">Paket</th><th className="p-3">Bearbeiter / Team</th><th className="p-3">Fortschritt</th><th className="p-3">Status</th></tr>
          </thead>
          <tbody>
            {filtered.map((b) => (
              <RowLink key={b.id} href={`/backoffice/anfragen/${b.id}`} className={`border-l-4 border-t border-neutral-800 ${STATUS_BAR[b.status]}`}>
                <td className="p-3 font-mono text-amber-400">#{b.number}</td>
                <td className="p-3"><div className="font-medium">{b.eventName}</div><div className="text-xs text-neutral-500">{b.organizer} · {b.eventLocation}</div></td>
                <td className="whitespace-nowrap p-3">{b.days[0] ? fmtDay(b.days[0].date) : "–"}{b.days.length > 1 && <div className="text-xs text-neutral-500">+{b.days.length - 1} Tage</div>}</td>
                <td className="p-3"><div className="flex flex-wrap gap-1">{b.series.map((s) => <span key={s.seriesId} className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white" style={{ background: s.series.color }}>{s.series.code}</span>)}</div></td>
                <td className="p-3">{b.package?.name ?? (b.customOffer ? <span className="text-sky-300">individuell</span> : "–")}</td>
                <td className="p-3"><div>{b.owner?.name ?? <span className="text-neutral-500">–</span>}</div>{b.team && <div className="flex items-center gap-1 text-xs text-neutral-400"><span className="inline-block size-2 rounded-full" style={{ background: b.team.color }} />{b.team.name}</div>}</td>
                <td className="p-3"><Progress steps={jobSteps(b)} /></td>
                <td className="p-3"><StatusBadge status={b.status} /></td>
              </RowLink>
            ))}
            {filtered.length === 0 && <tr><td colSpan={8} className="p-6 text-center text-neutral-500">Keine Jobs in dieser Ansicht.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
