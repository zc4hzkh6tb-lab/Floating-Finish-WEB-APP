import { requireArea } from "@/lib/gate";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { STATUS_LABEL } from "@/lib/labels";
import { isOrder, seriesOverview } from "@/lib/mapdata";
import { deleteSeriesEvent, importSeriesEvents, saveSeriesEvent } from "./actions";
import { Card, L, NewTitle, Page, SaveButton } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Serientermine" };

const day = (d: Date) => d.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" });

export default async function TerminePage({ searchParams }: { searchParams: Promise<{ jahr?: string; serie?: string; nur?: string }> }) {
  await requireArea("jobs");
  const sp = await searchParams;
  const now = new Date().getFullYear();
  const year = Number(sp.jahr) || now;
  const [all, series, bookings] = await Promise.all([
    seriesOverview(year),
    prisma.series.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.bookingRequest.findMany({ where: { status: { not: "ABGESAGT" } }, orderBy: { number: "desc" }, take: 200, select: { id: true, number: true, eventName: true } }),
  ]);
  const rows = all.filter((e) => (!sp.serie || e.series.code === sp.serie) && (!sp.nur || (sp.nur === "ohne" ? !e.job : sp.nur === "auftrag" ? e.job && isOrder(e.job.status) : e.job && !isOrder(e.job.status))));
  const q = (p: Record<string, string | undefined>) => `?${new URLSearchParams(Object.entries({ jahr: String(year), serie: sp.serie, nur: sp.nur, ...p }).filter(([, v]) => v) as [string, string][])}`;
  const chip = (active: boolean) => `rounded px-2 py-1 text-xs ${active ? "bg-neutral-700 text-white" : "text-neutral-400 hover:bg-neutral-800"}`;
  const withOrder = all.filter((e) => e.job && isOrder(e.job.status)).length;
  const withReq = all.filter((e) => e.job && !isOrder(e.job.status)).length;
  return (
    <Page
      title={`Serientermine ${year}`}
      intro="Kalender der Serien (DTTO, NTTM …) und ob wir dort einen Auftrag haben. Ein Job wird automatisch zugeordnet, wenn Serie und Tag übereinstimmen; sonst von Hand wählen."
      actions={
        <div className="flex gap-2">
          {[now - 1, now, now + 1].map((y) => <Link key={y} href={q({ jahr: String(y) })} className={`btn-ghost !py-1.5 text-sm ${y === year ? "!border-amber-500 text-amber-300" : ""}`}>{y}</Link>)}
          <Link href={`/backoffice/karte?jahr=${year}`} className="btn-ghost !py-1.5 text-sm">Karte</Link>
        </div>
      }
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Link href={q({ serie: undefined })} className={chip(!sp.serie)}>alle Serien</Link>
        {series.map((s) => <Link key={s.id} href={q({ serie: s.code })} className={chip(sp.serie === s.code)}><span className="mr-1 inline-block size-2 rounded-full" style={{ background: s.color }} />{s.code} <span className="opacity-60">{all.filter((e) => e.seriesId === s.id).length}</span></Link>)}
        <span className="mx-2 text-neutral-600">|</span>
        <Link href={q({ nur: undefined })} className={chip(!sp.nur)}>alle {all.length}</Link>
        <Link href={q({ nur: "auftrag" })} className={chip(sp.nur === "auftrag")}>mit Auftrag {withOrder}</Link>
        <Link href={q({ nur: "anfrage" })} className={chip(sp.nur === "anfrage")}>Anfrage/Angebot {withReq}</Link>
        <Link href={q({ nur: "ohne" })} className={chip(sp.nur === "ohne")}>ohne Auftrag {all.length - withOrder - withReq}</Link>
      </div>
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="ff-cards w-full text-left text-sm">
          <thead className="bg-neutral-900 text-xs text-neutral-400"><tr><th className="p-3">Datum</th><th className="p-3">Serie</th><th className="p-3">Veranstaltung</th><th className="p-3">Ort</th><th className="p-3">Auftrag</th><th className="p-3" /></tr></thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id} className="border-t border-neutral-800 align-top">
                <td className="whitespace-nowrap p-3">{day(e.date)}{e.endDate && ` – ${day(e.endDate)}`}</td>
                <td className="p-3"><span className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white" style={{ background: e.series.color }}>{e.series.code}</span></td>
                <td className="ff-main p-3">{e.name}{e.notes && <div className="text-xs text-neutral-500">{e.notes}</div>}</td>
                <td className="p-3">{e.place}</td>
                <td className="p-3">
                  {e.job ? (
                    <Link href={`/backoffice/anfragen/${e.job.id}`} className={isOrder(e.job.status) ? "text-emerald-300" : "text-amber-300"}>
                      {isOrder(e.job.status) ? "✓" : "…"} #{e.job.number} {STATUS_LABEL[e.job.status]}{!e.linked && <span className="text-xs text-neutral-500"> (automatisch)</span>}
                    </Link>
                  ) : <span className="text-neutral-500">kein Auftrag</span>}
                </td>
                <td className="p-3">
                  <details>
                    <summary className="cursor-pointer text-xs text-neutral-400">bearbeiten</summary>
                    <form action={saveSeriesEvent} className="mt-2 grid w-72 gap-2">
                      <input type="hidden" name="id" value={e.id} />
                      <select name="seriesId" defaultValue={e.seriesId} className="input !py-1 text-xs">{series.map((s) => <option key={s.id} value={s.id}>{s.code}</option>)}</select>
                      <input name="name" defaultValue={e.name} className="input !py-1 text-xs" />
                      <div className="flex gap-1"><input name="date" type="date" defaultValue={e.date.toISOString().slice(0, 10)} className="input !py-1 text-xs" /><input name="endDate" type="date" defaultValue={e.endDate?.toISOString().slice(0, 10) ?? ""} className="input !py-1 text-xs" /></div>
                      <input name="place" defaultValue={e.place} className="input !py-1 text-xs" />
                      <select name="bookingId" defaultValue={e.bookingId ?? ""} className="input !py-1 text-xs"><option value="">Job: automatisch</option>{bookings.map((b) => <option key={b.id} value={b.id}>#{b.number} {b.eventName}</option>)}</select>
                      <input name="notes" defaultValue={e.notes ?? ""} placeholder="Notiz" className="input !py-1 text-xs" />
                      <SaveButton />
                    </form>
                    <form action={deleteSeriesEvent} className="mt-1"><input type="hidden" name="id" value={e.id} /><button className="text-xs text-red-400">Termin löschen</button></form>
                  </details>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-neutral-500">Keine Termine. Unten anlegen oder eine Liste einfügen.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <NewTitle>Termin anlegen</NewTitle>
          <form action={saveSeriesEvent} className="grid gap-3 sm:grid-cols-2">
            <L label="Serie"><select name="seriesId" className="input">{series.map((s) => <option key={s.id} value={s.id}>{s.code} – {s.name}</option>)}</select></L>
            <L label="Name"><input name="name" placeholder="z. B. Trecker-Treck Musterdorf" className="input" required /></L>
            <L label="Datum"><input name="date" type="date" className="input" required /></L>
            <L label="bis (optional)"><input name="endDate" type="date" className="input" /></L>
            <L label="Ort (mit PLZ für die Karte)" className="sm:col-span-2"><input name="place" placeholder="z. B. 12345 Musterdorf" className="input" /></L>
            <div><SaveButton label="Hinzufügen" /></div>
          </form>
        </Card>
        <Card>
          <NewTitle>Liste einfügen</NewTitle>
          <form action={importSeriesEvents} className="space-y-2">
            <select name="seriesId" className="input">{series.map((s) => <option key={s.id} value={s.id}>{s.code} – {s.name}</option>)}</select>
            <textarea name="rows" rows={5} className="input font-mono text-xs" placeholder={"Eine Zeile je Termin: Datum; Name; Ort\n13.06.2027; Trecker-Treck Musterdorf; 12345 Musterdorf\n20.06.2027-21.06.2027; Pulling Beispielstadt; Beispielstadt"} />
            <SaveButton label="Importieren" />
          </form>
        </Card>
      </div>
    </Page>
  );
}
