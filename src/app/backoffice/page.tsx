import { requireArea } from "@/lib/gate";
import Link from "next/link";
import type { BookingStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { STAGES, STATUS_BAR, STATUS_LABEL, eur, fmtDay, lineSum } from "@/lib/labels";
import { StatusBadge } from "./StatusBadge";
import { PinButton } from "./Favorites";
import { Filters } from "./Filters";
import { RowLink } from "./RowLink";
import { Progress, jobSteps } from "./Progress";
import { ensureChecklists } from "@/lib/checklists";
import { stockOverview } from "@/lib/stock";

export const dynamic = "force-dynamic";
export const metadata = { title: "Jobs" };

type SP = { phase?: string; q?: string; mine?: string; team?: string; status?: string; sort?: string; dir?: string };
const SORTS = ["nr", "name", "veranstalter", "termin", "geaendert", "bearbeiter", "status"] as const;
type Sort = (typeof SORTS)[number];
const SORT_LABEL: Record<Sort, string> = { nr: "Nummer", name: "Name", veranstalter: "Veranstalter", termin: "Termin", geaendert: "letzter Änderung", bearbeiter: "Bearbeiter", status: "Status" };

const fmtTime = (d: Date) => d.toLocaleString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });

export default async function JobsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireArea("jobs");
  const sp = await searchParams;
  const stage = STAGES.find(([k]) => k === sp.phase) ?? STAGES[0];
  const controlling = stage[0] === "controlling";
  const sort: Sort = (SORTS as readonly string[]).includes(sp.sort ?? "") ? (sp.sort as Sort) : controlling ? "geaendert" : "termin";
  const dir = sp.dir === "desc" || (!sp.dir && sort === "geaendert") ? -1 : 1;
  const where: Prisma.BookingRequestWhereInput = {
    ...(sp.q ? { OR: [{ eventName: { contains: sp.q, mode: "insensitive" } }, { organizer: { contains: sp.q, mode: "insensitive" } }, { eventLocation: { contains: sp.q, mode: "insensitive" } }] } : {}),
    ...(sp.team ? { teamId: sp.team } : {}),
    ...(sp.mine ? { ownerId: sp.mine } : {}),
  };
  await ensureChecklists({});
  const [all, teams, users, stock] = await Promise.all([
    prisma.bookingRequest.findMany({
      where,
      include: {
        days: { orderBy: { date: "asc" } },
        package: true,
        series: { include: { series: true } },
        owner: true,
        team: true,
        offers: { select: { status: true, createdAt: true, items: { select: { quantity: true, unitPrice: true } } }, orderBy: { createdAt: "desc" } },
        documents: { select: { type: true } },
        staff: { select: { status: true, userId: true } },
        checklists: { where: { removed: false }, select: { userId: true, items: { select: { done: true } } } },
        plans: { select: { id: true } },
        materials: { select: { packed: true } },
        positions: { select: { kind: true, packed: true } },
        events: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true, actor: true, text: true } },
      },
    }),
    prisma.crewTeam.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.user.findMany({ where: { role: { in: ["ADMIN", "PLANUNG"] }, active: true }, orderBy: { name: "asc" } }),
    stockOverview(),
  ]);
  const inStage = (b: { status: BookingStatus }, st: readonly string[]) => st.includes(b.status);
  const changed = (b: (typeof all)[number]) => (b.events[0] && b.events[0].createdAt > b.updatedAt ? b.events[0].createdAt : b.updatedAt);
  const order = Object.keys(STATUS_LABEL);
  const key = (b: (typeof all)[number]): string | number => {
    switch (sort) {
      case "nr": return b.number;
      case "name": return b.eventName.toLowerCase();
      case "veranstalter": return b.organizer.toLowerCase();
      case "termin": return b.days[0]?.date.getTime() ?? Number.MAX_SAFE_INTEGER;
      case "geaendert": return changed(b).getTime();
      case "bearbeiter": return b.owner?.name.toLowerCase() ?? "~";
      case "status": return order.indexOf(b.status);
    }
  };
  const list = all
    .filter((b) => inStage(b, stage[2]) && (!sp.status || b.status === sp.status))
    .sort((a, b) => {
      const x = key(a);
      const y = key(b);
      return (x < y ? -1 : x > y ? 1 : 0) * dir;
    });

  const base = { phase: sp.phase, q: sp.q, mine: sp.mine, team: sp.team, status: sp.status, sort: sp.sort, dir: sp.dir };
  const link = (p: Partial<SP>) => {
    const q = new URLSearchParams(Object.entries({ ...base, ...p }).filter(([, v]) => v) as [string, string][]);
    return `/backoffice?${q}`;
  };
  const tab = (active: boolean) => `whitespace-nowrap rounded-full border px-3 py-1.5 text-sm lg:py-1 ${active ? "border-amber-500 bg-amber-500 font-semibold text-black" : "border-neutral-700 text-neutral-300 hover:border-neutral-500"}`;
  const Th = ({ s, children, className = "" }: { s?: Sort; children: React.ReactNode; className?: string }) =>
    s ? (
      <th className={`p-3 ${className}`}>
        <Link href={link({ sort: s, dir: sort === s ? (dir === 1 ? "desc" : "asc") : s === "geaendert" ? "desc" : "asc" })} className={`hover:text-white ${sort === s ? "text-amber-400" : ""}`}>
          {children} {sort === s ? (dir === 1 ? "▲" : "▼") : <span className="opacity-30">↕</span>}
        </Link>
      </th>
    ) : (
      <th className={`p-3 ${className}`}>{children}</th>
    );
  const statuses = [...new Set(stage[2])] as BookingStatus[];

  return (
    <div className="mx-auto max-w-7xl px-4 py-5 lg:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-1 text-2xl font-bold">{controlling ? "Controlling" : stage[1] === "Alle offenen" ? "Jobs" : stage[1]}<PinButton title="Jobs" /></h1>
        <div className="flex gap-2">
          {stage[0] === "angebote" && <Link href="/backoffice/angebote" className="btn-ghost !py-2 text-sm">Alle Angebotsdokumente</Link>}
          <Link href="/backoffice/schnellanfrage" className="btn-primary !py-2 text-sm">+ Neue Anfrage</Link>
        </div>
      </div>
      <div className="ff-tabs -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0">
        {STAGES.map(([k, l, sts]) => (
          <Link key={k} href={link({ phase: k, status: undefined })} className={tab(stage[0] === k)}>
            {l} <span className="opacity-60">{all.filter((b) => inStage(b, sts)).length}</span>
          </Link>
        ))}
      </div>
      {statuses.length > 1 && (
        <div className="mt-3 hidden flex-wrap gap-1.5 text-xs lg:flex">
          <Link href={link({ status: undefined })} className={`rounded px-2 py-1 ${!sp.status ? "bg-neutral-700 text-white" : "text-neutral-400 hover:bg-neutral-800"}`}>alle Status</Link>
          {statuses.map((st) => (
            <Link key={st} href={link({ status: st })} className={`rounded px-2 py-1 ${sp.status === st ? "bg-neutral-700 text-white" : "text-neutral-400 hover:bg-neutral-800"}`}>
              {STATUS_LABEL[st]} <span className="opacity-60">{all.filter((b) => b.status === st).length}</span>
            </Link>
          ))}
        </div>
      )}
      <Filters className="mt-3 flex flex-wrap items-center gap-2 text-sm" active={[sp.mine, sp.team, sp.status].filter(Boolean).length} search={<input name="q" type="search" defaultValue={sp.q} placeholder="Suche: VA, Veranstalter, Ort" aria-label="Suche" className="input min-w-0 max-lg:flex-1 lg:!w-64" />}>
        {sp.phase && <input type="hidden" name="phase" value={sp.phase} />}
        {sp.dir && <input type="hidden" name="dir" value={sp.dir} />}
        <select name="mine" defaultValue={sp.mine ?? ""} className="input !w-auto"><option value="">alle Bearbeiter</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
        <select name="team" defaultValue={sp.team ?? ""} className="input !w-auto"><option value="">alle Teams</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        {/* Am Rechner sortiert man über die Spaltentitel */}
        <select name="sort" defaultValue={sort} aria-label="Sortieren nach" className="input lg:hidden">{SORTS.map((x) => <option key={x} value={x}>Sortiert nach {SORT_LABEL[x]}</option>)}</select>
        {statuses.length > 1 && <select name="status" defaultValue={sp.status ?? ""} aria-label="Status" className="input lg:hidden"><option value="">alle Status</option>{statuses.map((st) => <option key={st} value={st}>{STATUS_LABEL[st]}</option>)}</select>}
      </Filters>
      {stage[0] === "archiv" && <p className="mt-3 text-sm text-neutral-400">Abgeschlossene und abgesagte Jobs. Sie tauchen in den anderen Listen nicht mehr auf, bleiben hier aber zum Nachschlagen. Über den Status im Job lassen sie sich wieder öffnen.</p>}
      <div className="mt-4 overflow-x-auto rounded-xl border border-neutral-800">
        <table className="ff-cards w-full text-left text-sm">
          <thead className="bg-neutral-900 text-xs text-neutral-400">
            <tr>
              <Th s="nr">Nr.</Th>
              <Th s="name">Veranstaltung</Th>
              <Th s="termin">Termin</Th>
              {controlling ? <Th s="veranstalter">Veranstalter</Th> : <Th>Serie</Th>}
              {controlling ? <Th>Angebot</Th> : <Th>Paket</Th>}
              <Th s="bearbeiter">Bearbeiter / Team</Th>
              {controlling ? <Th s="geaendert">Zuletzt geändert</Th> : <Th>Fortschritt</Th>}
              <Th s="status">Status</Th>
            </tr>
          </thead>
          <tbody>
            {list.map((b) => {
              const offer = b.offers[0];
              return (
                <RowLink key={b.id} href={`/backoffice/anfragen/${b.id}`} className={`border-l-4 border-t border-neutral-800 ${STATUS_BAR[b.status]}`}>
                  <td className="ff-first ff-bare p-3 font-mono text-amber-400">#{b.number}</td>
                  <td className="ff-main p-3"><div className="font-medium">{b.eventName}</div><div className="text-xs text-neutral-500">{controlling ? b.eventLocation : `${b.organizer} · ${b.eventLocation}`}</div></td>
                  <td className="whitespace-nowrap p-3">{b.days[0] ? fmtDay(b.days[0].date) : "–"}{b.days.length > 1 && <div className="text-xs text-neutral-500">+{b.days.length - 1} Tage</div>}</td>
                  {controlling ? (
                    <td className="p-3">{b.organizer}</td>
                  ) : (
                    <td className="p-3"><div className="flex flex-wrap gap-1">{b.series.map((s) => <span key={s.seriesId} className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white" style={{ background: s.series.color }}>{s.series.code}</span>)}</div></td>
                  )}
                  {controlling ? (
                    <td className="whitespace-nowrap p-3">{offer ? eur(offer.items.reduce((n, i) => n + lineSum(i), 0)) : <span className="text-neutral-600">–</span>}</td>
                  ) : (
                    <td className="p-3">{b.package?.name ?? (b.customOffer ? <span className="text-sky-300">individuell</span> : "–")}</td>
                  )}
                  <td className="p-3"><div>{b.owner?.name ?? <span className="text-neutral-500">–</span>}</div>{b.team && <div className="flex items-center gap-1 text-xs text-neutral-400"><span className="inline-block size-2 rounded-full" style={{ background: b.team.color }} />{b.team.name}</div>}</td>
                  {controlling ? (
                    <td className="p-3 text-xs"><div>{fmtTime(changed(b))} · {b.events[0]?.actor ?? "–"}</div><div className="max-w-56 truncate text-neutral-500">{b.events[0]?.text}</div></td>
                  ) : (
                    <td className="ff-bare p-3"><Progress steps={jobSteps(b)} /></td>
                  )}
                  <td className="ff-bare p-3"><StatusBadge status={b.status} />{stock.shortages.has(b.id) && <div className="mt-1 text-xs font-semibold text-red-400" title={stock.shortages.get(b.id)!.map((x) => `${x.name}: ${x.need}/${x.have}${x.person ? ` (bei ${x.person})` : x.site ? ` (${x.site})` : ""}`).join("\n")}>⚠ Engpass</div>}</td>
                </RowLink>
              );
            })}
            {list.length === 0 && <tr><td colSpan={8} className="p-6 text-center text-neutral-500">Keine Jobs in dieser Ansicht.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
