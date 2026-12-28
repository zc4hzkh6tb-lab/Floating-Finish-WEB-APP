import Link from "next/link";
import { prisma } from "@/lib/db";
import { eur } from "@/lib/labels";
import { loadLedger, totals, type Entry } from "@/lib/ledger";

const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const sign = (n: number) => (n < -0.004 ? "text-red-400" : n > 0.004 ? "text-emerald-400" : "text-neutral-500");

function Tile({ label, value, sub, cls = "" }: { label: string; value: number; sub: string; cls?: string }) {
  return (
    <div className="rounded-xl border border-neutral-800 p-4">
      <div className="text-xs uppercase tracking-wide text-neutral-500">{label}</div>
      <div className={`mt-1 text-2xl font-bold tabular-nums ${cls}`}>{eur(value)}</div>
      <div className="text-xs text-neutral-500">{sub}</div>
    </div>
  );
}

/** Einnahmen gegen Ausgaben je Zeile, mit einem Balken je Wert auf gemeinsamer Skala. */
function Compare({ title, head, rows }: { title: string; head: string; rows: { key: string; label: React.ReactNode; income: number; spent: number }[] }) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.income, r.spent]));
  const bar = (v: number, cls: string) => <div className={`h-2 rounded-r ${cls}`} style={{ width: `${(Math.max(0, v) / max) * 100}%`, minWidth: v > 0 ? 2 : 0 }} />;
  return (
    <section>
      <h3 className="mb-2 font-semibold">{title}</h3>
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="ff-cards w-full text-sm">
          <thead className="bg-neutral-900 text-left text-xs text-neutral-400"><tr><th className="p-2">{head}</th><th className="w-1/3 p-2">Vergleich</th><th className="p-2 text-right">Einnahmen</th><th className="p-2 text-right">Ausgaben</th><th className="p-2 text-right">Ergebnis</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={5} className="p-4 text-center text-neutral-500">Noch nichts im Zeitraum</td></tr>}
            {rows.map((r) => (
              <tr key={r.key} className="border-t border-neutral-800 tabular-nums">
                <td className="ff-main p-2">{r.label}</td>
                <td className="hidden p-2 sm:table-cell"><div className="space-y-0.5" aria-hidden>{bar(r.income, "bg-emerald-500")}{bar(r.spent, "bg-amber-500")}</div></td>
                <td className="p-2 text-right">{eur(r.income)}</td>
                <td className="p-2 text-right">{eur(r.spent)}</td>
                <td className={`p-2 text-right font-semibold ${sign(r.income - r.spent)}`}>{eur(r.income - r.spent)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-1 hidden gap-4 text-xs text-neutral-500 sm:flex"><span><span className="mr-1 inline-block size-2 rounded-sm bg-emerald-500" />Einnahmen</span><span><span className="mr-1 inline-block size-2 rounded-sm bg-amber-500" />Ausgaben</span></p>
    </section>
  );
}

function Groups({ title, list, by, empty }: { title: string; list: Entry[]; by: (e: Entry) => string | undefined; empty: string }) {
  const m = new Map<string, { net: number; planned: number }>();
  for (const e of list) {
    const k = by(e);
    if (!k) continue;
    const x = m.get(k) ?? { net: 0, planned: 0 };
    m.set(k, { net: x.net + e.net, planned: x.planned + (e.planned ? e.net : 0) });
  }
  const rows = [...m].sort((a, b) => b[1].net - a[1].net).slice(0, 15);
  const max = Math.max(1, ...rows.map(([, v]) => v.net));
  return (
    <section className="rounded-xl border border-neutral-800 p-4">
      <h3 className="mb-3 font-semibold">{title}</h3>
      {rows.length === 0 && <p className="text-sm text-neutral-500">{empty}</p>}
      <div className="space-y-1.5">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[minmax(90px,38%)_1fr_auto] items-center gap-2 text-sm">
            <span className="truncate text-neutral-300" title={k}>{k}</span>
            <div className="h-3 rounded-r bg-neutral-800/50"><div className="h-3 rounded-r bg-amber-500" style={{ width: `${Math.max(0, v.net / max) * 100}%`, minWidth: v.net > 0 ? 3 : 0 }} /></div>
            <span className="w-28 text-right tabular-nums">{eur(v.net)}{v.planned > 0 && <span className="block text-[11px] text-neutral-500">geplant {eur(v.planned)}</span>}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Reiter „Einnahmen & Ausgaben“. jobIds: bei gesetztem Filter (Serie, Lagerort, Team) nur Beträge dieser Jobs. */
export async function LedgerTab({ year, jobIds, yearHref }: { year: number | null; jobIds: Set<string> | null; yearHref: (y: number) => string }) {
  const [{ entries: all, jobs: allJobs }, unchecked] = await Promise.all([loadLedger(), prisma.purchaseInvoice.count({ where: { status: "PRUEFEN" } })]);
  const scope = all.filter((e) => !jobIds || (e.bookingId && jobIds.has(e.bookingId)));
  const y = (e: { day: string }) => Number(e.day.slice(0, 4));
  const list = scope.filter((e) => year === null || y(e) === year);
  const jobs = allJobs.filter((j) => (!jobIds || jobIds.has(j.id)) && (year === null || y(j) === year)).sort((a, b) => b.day.localeCompare(a.day));
  const t = totals(list);
  const years = [...new Set(scope.map(y))].sort((a, b) => b - a);
  const missing = jobs.filter((j) => !j.invoiced);
  const out = list.filter((e) => e.out);
  const split = (l: Entry[]) => { const x = totals(l); return { income: x.income, spent: x.spent }; };
  return (
    <div className="space-y-6">
      <p className="text-sm text-neutral-400">Was wirklich berechnet und bezahlt wurde, alles netto: Rechnungen an Kunden und Zuschüsse der Verbände gegen geprüfte Eingangsrechnungen. Honorare, Zumiete und Nebenkosten aus vergangenen Jobs zählen mit dem geplanten Betrag, bis die Rechnung dazu da ist. Das ersetzt nicht den Abschluss vom Steuerbüro.</p>
      {jobIds && <p className="text-sm text-amber-200">Mit Filter siehst du nur Beträge, die zu diesen Jobs gehören. Allgemeine Kosten wie Geräte, Abos oder Miete fehlen dann.</p>}
      {(unchecked > 0 || missing.length > 0) && (
        <ul className="space-y-1 rounded-lg border border-amber-700 bg-amber-500/10 p-3 text-sm text-amber-100">
          {unchecked > 0 && <li><Link href="/backoffice/eingangsrechnungen?filter=pruefen" className="underline">{unchecked} Eingangsrechnung{unchecked > 1 ? "en sind" : " ist"} noch zu prüfen</Link> und hier nicht enthalten.</li>}
          {missing.length > 0 && <li>{missing.length} Job{missing.length > 1 ? "s sind" : " ist"} vorbei, aber noch nicht berechnet: {missing.slice(0, 5).map((j, i) => <span key={j.id}>{i > 0 && ", "}<Link href={`/backoffice/anfragen/${j.id}?tab=kalkulation`} className="underline">#{j.number} {j.eventName}</Link></span>)}{missing.length > 5 && " …"}</li>}
        </ul>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Einnahmen" value={t.income} sub="berechnet, netto" />
        <Tile label="Ausgaben" value={t.spent} sub={t.planned > 0 ? `davon ${eur(t.planned)} geplant, Rechnung fehlt` : "netto"} />
        <Tile label="Ergebnis" value={t.result} cls={sign(t.result)} sub="Einnahmen minus Ausgaben" />
        <Tile label="Ohne Anschaffungen" value={t.result + t.invest} cls={sign(t.result + t.invest)} sub={`Geräte gekauft für ${eur(t.invest)}`} />
      </div>
      {year === null || years.length > 1 ? <Compare title="Jahre im Vergleich" head="Jahr" rows={years.map((v) => ({ key: String(v), label: <Link href={yearHref(v)} className="text-amber-400">{v}</Link>, ...split(scope.filter((e) => y(e) === v)) }))} /> : null}
      {year !== null && <Compare title={`Monate ${year}`} head="Monat" rows={MONTHS.map((m, i) => ({ key: m, label: m, ...split(list.filter((e) => Number(e.day.slice(5, 7)) === i + 1)) })).filter((r) => r.income || r.spent)} />}
      <div className="grid gap-4 lg:grid-cols-2">
        <Groups title="Ausgaben nach Kostenart" list={out} by={(e) => e.label} empty="Noch keine Ausgaben im Zeitraum" />
        <Groups title="Ausgaben nach Lieferant" list={out} by={(e) => e.supplier} empty="Noch keine geprüften Eingangsrechnungen" />
      </div>
      <section>
        <h3 className="mb-2 font-semibold">Was ist je Job übrig geblieben?</h3>
        <div className="overflow-x-auto rounded-xl border border-neutral-800">
          <table className="ff-cards w-full text-sm">
            <thead className="bg-neutral-900 text-left text-xs text-neutral-400"><tr><th className="p-2">Job</th><th className="p-2">Datum</th><th className="p-2 text-right">Einnahmen</th><th className="p-2 text-right">Kosten</th><th className="p-2 text-right">bleibt</th></tr></thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id} className="border-t border-neutral-800 tabular-nums">
                  <td className="ff-main p-2"><Link href={`/backoffice/anfragen/${j.id}?tab=kalkulation`} className="text-amber-400">#{j.number} {j.eventName}</Link></td>
                  <td className="p-2">{new Date(j.day).toLocaleDateString("de-DE", { timeZone: "UTC" })}</td>
                  <td className="p-2 text-right">{j.invoiced ? eur(j.income) : <span className="text-amber-300">{j.income ? `${eur(j.income)}, ` : ""}noch nicht berechnet</span>}</td>
                  <td className="p-2 text-right">{eur(j.cost)}</td>
                  <td className={`p-2 text-right font-semibold ${j.invoiced ? sign(j.income - j.cost) : ""}`}>{j.invoiced ? eur(j.income - j.cost) : "–"}</td>
                </tr>
              ))}
              {jobs.length === 0 && <tr><td colSpan={5} className="p-4 text-center text-neutral-500">Keine vergangenen Aufträge im Zeitraum</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="mt-1 text-xs text-neutral-500">Nur direkte Kosten des Jobs, ohne Anteil an Geräten, Wartung und Abos.</p>
      </section>
    </div>
  );
}
