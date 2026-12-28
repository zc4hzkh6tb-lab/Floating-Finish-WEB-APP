import Link from "next/link";
import type { materialReport } from "@/lib/costingDb";
import { eur, fmtDay, STATUS_LABEL } from "@/lib/labels";
import { Stat } from "../kalkulation/fields";

const n1 = (n: number) => n.toLocaleString("de-DE", { maximumFractionDigits: 1 });

/** Eigene Kosten eines Jahres und wie sie sich auf die durchgeführten Jobs verteilen. */
export function MaterialTab({ year, report: r, show, filtered }: { year: number; report: Awaited<ReturnType<typeof materialReport>>; show: Set<string>; filtered: boolean }) {
  const jobs = r.jobs.filter((j) => show.has(j.id));
  const sum = (f: (j: (typeof jobs)[number]) => number) => jobs.reduce((n, j) => n + f(j), 0);
  const parts = [["Wertverlust", r.sum.wear], ["Wartung und laufende Kosten, eingetragen", r.sum.entered], ["Wartung und laufende Kosten, geschätzt", r.sum.estimated], ["Abos", r.sum.subs], ["Kosten je Vermietung und Verbrauch", r.sum.usage]] as const;
  const max = Math.max(1, ...parts.map(([, v]) => v));
  const used = r.articles.filter((a) => a.total > 0 || a.pieceDays > 0);
  const result = (v: number) => <span className={v < 0 ? "text-red-400" : "text-emerald-400"}>{eur(v)}</span>;
  return (
    <div className="space-y-6">
      <p className="text-sm text-neutral-400">Zeitraum: {year}{r.running && ", vom 1. Januar bis heute"}. Es zählen nur Jobs mit dem Status „{STATUS_LABEL.DURCHGEFUEHRT}“ oder „{STATUS_LABEL.ABGERECHNET}“. Jedes Gerät verteilt seine Kosten auf die Tage, an denen es wirklich im Einsatz war.</p>
      {r.waiting > 0 && <p className="rounded-lg border border-amber-800 bg-amber-950/30 px-3 py-2 text-sm text-amber-200">{r.waiting === 1 ? "Ein vergangener Auftrag steht" : `${r.waiting} vergangene Aufträge stehen`} noch nicht auf „Durchgeführt“ und {r.waiting === 1 ? "fehlt" : "fehlen"} deshalb hier.</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Eigene Kosten gesamt" value={eur(r.total)} note="ganze Firma" tone="main" />
        <Stat label="Auf Jobs verteilt" value={eur(r.onJobs)} note={r.total > 0 ? `${Math.round((r.onJobs / r.total) * 100)} %, ${r.jobs.length} Jobs mit ${r.jobDays} Tagen` : undefined} />
        <Stat label="Ohne Einsatz" value={eur(r.idle)} note="Kosten von Material, das in keinem Job war" tone={r.idle > r.onJobs ? "bad" : undefined} />
        <Stat label="Mit Planwerten gedeckt" value={eur(r.planned)} note={r.planned < r.onJobs ? `${eur(r.onJobs - r.planned)} weniger als tatsächlich angefallen` : "mindestens so viel, wie angefallen ist"} tone={r.planned < r.onJobs ? "bad" : "good"} />
      </div>
      <section className="rounded-xl border border-neutral-800 p-4">
        <h3 className="mb-3 font-semibold">Woraus sich die Kosten zusammensetzen</h3>
        <div className="space-y-1.5">
          {parts.map(([label, v]) => (
            <div key={label} className="grid grid-cols-[minmax(90px,38%)_1fr_auto] items-center gap-2 text-sm">
              <span className="text-neutral-300">{label}</span>
              <div className="h-3 rounded-r bg-neutral-800/50"><div className="h-3 rounded-r bg-amber-500" style={{ width: `${(v / max) * 100}%`, minWidth: v ? 3 : 0 }} /></div>
              <span className="w-24 text-right tabular-nums">{eur(v)}</span>
            </div>
          ))}
        </div>
        {r.missing > 0 && <p className="mt-3 text-xs text-amber-300">Bei {r.missing} {r.missing === 1 ? "Artikel" : "Artikeln"} fehlt der Neupreis, die echten Kosten liegen also höher. <Link href="/backoffice/materialkosten?zeige=neupreis" className="underline">Diese anzeigen</Link></p>}
      </section>
      <section>
        <h3 className="mb-2 font-semibold">Durchgeführte Jobs</h3>
        <div className="overflow-x-auto rounded-xl border border-neutral-800">
          <table className="ff-cards w-full text-sm">
            <thead className="bg-neutral-900 text-left text-xs text-neutral-400"><tr><th className="p-2">Job</th><th className="p-2">Termin</th><th className="p-2 text-right">Tage</th><th className="p-2 text-right">Einnahmen</th><th className="p-2 text-right">Direkte Kosten</th><th className="p-2 text-right">Eigene Kosten nach Plan</th><th className="p-2 text-right">Eigene Kosten tatsächlich</th><th className="p-2 text-right">Bleibt übrig</th></tr></thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id} className="border-t border-neutral-800 tabular-nums">
                  <td className="ff-main p-2"><Link href={`/backoffice/anfragen/${j.id}?tab=kalkulation`} className="text-amber-400">#{j.number} {j.name}</Link></td>
                  <td className="p-2">{fmtDay(j.date)}</td>
                  <td className="p-2 text-right">{j.days}</td>
                  <td className="p-2 text-right">{eur(j.revenue)}</td>
                  <td className="p-2 text-right">{eur(j.direct)}</td>
                  <td className="p-2 text-right text-neutral-400">{eur(j.plan)}</td>
                  <td className="p-2 text-right">{eur(j.actual)}</td>
                  <td className="p-2 text-right font-semibold">{result(j.result)}</td>
                </tr>
              ))}
              {jobs.length > 0 && <tr className="border-t border-neutral-700 font-semibold tabular-nums"><td className="ff-main p-2">Summe</td><td /><td className="p-2 text-right">{sum((j) => j.days)}</td><td className="p-2 text-right">{eur(sum((j) => j.revenue))}</td><td className="p-2 text-right">{eur(sum((j) => j.direct))}</td><td className="p-2 text-right text-neutral-400">{eur(sum((j) => j.plan))}</td><td className="p-2 text-right">{eur(sum((j) => j.actual))}</td><td className="p-2 text-right">{result(sum((j) => j.result))}</td></tr>}
              {jobs.length === 0 && <tr><td colSpan={8} className="p-4 text-center text-neutral-500">Keine durchgeführten Jobs im Zeitraum.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="mt-1 text-xs text-neutral-500">Einnahmen aus den Positionen des Jobs, mit Zuschüssen. Direkte Kosten sind Zumiete, Honorare und Nebenkosten.{filtered && " Die Filter gelten nur für diese Liste, alle anderen Zahlen zeigen die ganze Firma."}</p>
      </section>
      <section>
        <h3 className="mb-2 font-semibold">Geräte: geplant und tatsächlich</h3>
        <div className="overflow-x-auto rounded-xl border border-neutral-800">
          <table className="ff-cards w-full text-sm">
            <thead className="bg-neutral-900 text-left text-xs text-neutral-400"><tr><th className="p-2">Artikel</th><th className="p-2 text-right">Bestand</th><th className="p-2 text-right">Kosten</th><th className="p-2 text-right">Miettage geplant</th><th className="p-2 text-right">Miettage tatsächlich</th><th className="p-2 text-right">Kosten je Tag geplant</th><th className="p-2 text-right">Kosten je Tag tatsächlich</th></tr></thead>
            <tbody>
              {used.map((a) => (
                <tr key={a.id} className="border-t border-neutral-800 tabular-nums">
                  <td className="ff-main p-2"><Link href={`/backoffice/inventar/${a.id}#kosten`} className="text-amber-400">{a.name}</Link></td>
                  <td className="p-2 text-right">{a.pieces}</td>
                  <td className="p-2 text-right">{eur(a.total)}</td>
                  <td className="p-2 text-right">{a.plannedDays > 0 ? n1(a.plannedDays) : "–"}</td>
                  <td className="p-2 text-right">{n1(a.pieceDays)}</td>
                  <td className="p-2 text-right">{eur(a.planRate)}</td>
                  <td className={`p-2 text-right ${a.rate != null && a.rate > a.planRate * 1.005 ? "text-red-400" : ""}`}>{a.rate != null ? eur(a.rate) : "nicht im Einsatz"}</td>
                </tr>
              ))}
              {used.length === 0 && <tr><td colSpan={7} className="p-4 text-center text-neutral-500">Noch keine Kosten eingetragen.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="mt-1 text-xs text-neutral-500">Miettage zählen je Stück, zwei Kameras an zwei Tagen sind also vier. Kosten je Tag ohne die Beträge, die nur bei einer Vermietung anfallen.</p>
      </section>
    </div>
  );
}
