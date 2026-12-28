import Link from "next/link";
import { categoryTree } from "@/lib/articles";
import { yearly } from "@/lib/costing";
import { loadCatalog } from "@/lib/costingDb";
import { requireArea } from "@/lib/gate";
import { eur } from "@/lib/labels";
import { Filters } from "../Filters";
import { Stat } from "../kalkulation/fields";
import { L, Page } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Materialkosten" };

export default async function MaterialCostsPage({ searchParams }: { searchParams: Promise<{ q?: string; cat?: string; zeige?: string }> }) {
  const { perms } = await requireArea("angebote");
  const sp = await searchParams;
  const [catalog, tree] = await Promise.all([loadCatalog(), categoryTree()]);
  const sub = (id: string): string[] => [id, ...(tree.byId.get(id)?.children.flatMap((c) => sub(c.id)) ?? [])];
  const cats = sp.cat ? new Set(sub(sp.cat)) : null;
  const q = sp.q?.toLowerCase();
  const all = catalog.articles
    .filter((a) => a.active && !a.placeholder && a.kind !== "VERBRAUCH" && catalog.pieces(a.id) > 0)
    .map((a) => {
      const o = catalog.own.get(a.id)!;
      const n = catalog.pieces(a.id);
      const newPrice = a.isSet ? (a.costing?.extraPurchase ?? null) : (a.costing?.newPrice ?? a.purchasePrice);
      return { ...a, n, newPrice, wear: o.depreciation * n, entered: o.entered * n, estimated: o.estimated * n, subs: o.subs * n, year: o.annual * n, day: o.annual / o.daysPerYear + o.perDay + o.perJob / catalog.rules.general.avgDays };
    })
    .filter((a) => !a.isSet || a.year > 0 || a.day > 0); // Sets nur, wenn sie eigene Kosten neben den Teilen haben
  const missing = all.filter((a) => !a.isSet && !a.newPrice).length;
  const rows = all
    .filter((a) => (!q || `${a.number ?? ""} ${a.name}`.toLowerCase().includes(q)) && (!cats || (a.categoryId && cats.has(a.categoryId))) && (sp.zeige !== "neupreis" || (!a.isSet && !a.newPrice)) && (sp.zeige !== "geschaetzt" || a.estimated > 0) && (sp.zeige !== "eingetragen" || a.entered > 0 || a.subs > 0))
    .sort((a, b) => b.year - a.year);
  const sum = (list: typeof all, f: (a: (typeof all)[number]) => number) => list.reduce((n, a) => n + f(a), 0);
  const general = catalog.costs.filter((c) => c.type === "ABO" && !c.articles.length).reduce((n, c) => n + (yearly(c) ?? 0), 0);
  const total = sum(all, (a) => a.year) + general;
  const filtered = rows.length !== all.length;
  return (
    <Page title="Materialkosten" intro="Was euer eigenes Material im Jahr kostet, auch wenn es im Regal liegt: Wertverlust, Wartung und Abos, jeweils für den ganzen Bestand. Eintragen kannst du alles auf der Seite des Artikels unter „Kosten“.">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Eigene Kosten pro Jahr" value={eur(total)} note={`${eur(total / 12)} im Monat`} tone="main" />
        <Stat label="Material neu zu kaufen" value={eur(sum(all, (a) => (a.newPrice ?? 0) * a.n))} note={missing > 0 ? `bei ${missing} ${missing === 1 ? "Artikel" : "Artikeln"} fehlt der Neupreis` : "Neupreise des ganzen Bestands"} />
        <Stat label="Wartung und laufende Kosten" value={eur(sum(all, (a) => a.entered + a.estimated))} note={`davon ${eur(sum(all, (a) => a.estimated))} geschätzt`} />
        <Stat label="Abos pro Jahr" value={eur(sum(all, (a) => a.subs) + general)} note={<Link href="/backoffice/materialkosten/abos" className="text-amber-400 hover:underline">Abos verwalten</Link>} />
      </div>
      <Filters active={[sp.cat, sp.zeige].filter(Boolean).length} search={<L label="Suche (Name, Nr.)" className="min-w-0 flex-1 lg:min-w-48"><input name="q" type="search" defaultValue={sp.q} className="input" /></L>}>
        <L label="Kategorie"><select name="cat" defaultValue={sp.cat ?? ""} className="input"><option value="">alle</option>{tree.flat.map((c) => <option key={c.id} value={c.id}>{c.path}</option>)}</select></L>
        <L label="Zeigen"><select name="zeige" defaultValue={sp.zeige ?? ""} className="input"><option value="">alle</option><option value="neupreis">ohne Neupreis</option><option value="geschaetzt">mit geschätzten Kosten</option><option value="eingetragen">mit eigenen Einträgen</option></select></L>
      </Filters>
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="ff-cards w-full text-sm">
          <thead className="bg-neutral-900 text-left text-xs text-neutral-400">
            <tr><th className="p-2">Artikel</th><th className="p-2 text-right">Bestand</th><th className="p-2 text-right">Neupreis / Stück</th><th className="p-2 text-right">Wertverlust / Jahr</th><th className="p-2 text-right">Laufend / Jahr</th><th className="p-2 text-right">Abos / Jahr</th><th className="p-2 text-right">Gesamt / Jahr</th><th className="p-2 text-right">Je Miettag und Stück</th></tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id} className="border-t border-neutral-800 tabular-nums">
                <td className="ff-main p-2"><Link href={perms.material !== "NONE" ? `/backoffice/inventar/${a.id}#kosten` : `/backoffice/kalkulation/geraete/${a.id}`} className="font-medium text-amber-400 hover:underline">{a.name}</Link></td>
                <td className="p-2 text-right">{a.n}</td>
                <td className="p-2 text-right">{a.newPrice ? eur(a.newPrice) : a.isSet ? "–" : <span className="text-amber-300">fehlt</span>}</td>
                <td className="p-2 text-right">{eur(a.wear)}</td>
                <td className="p-2 text-right">{eur(a.entered + a.estimated)}{a.estimated > 0 && <div className="text-xs text-neutral-500">{a.entered > 0 ? "teils geschätzt" : "geschätzt"}</div>}</td>
                <td className="p-2 text-right">{eur(a.subs)}</td>
                <td className="p-2 text-right font-semibold">{eur(a.year)}</td>
                <td className="p-2 text-right">{eur(a.day)}</td>
              </tr>
            ))}
            {rows.length > 0 && <tr className="border-t border-neutral-700 font-semibold tabular-nums"><td className="ff-main p-2">{filtered ? "Summe der Auswahl" : "Summe"}</td><td className="p-2 text-right">{sum(rows, (a) => a.n)}</td><td /><td className="p-2 text-right">{eur(sum(rows, (a) => a.wear))}</td><td className="p-2 text-right">{eur(sum(rows, (a) => a.entered + a.estimated))}</td><td className="p-2 text-right">{eur(sum(rows, (a) => a.subs))}</td><td className="p-2 text-right">{eur(sum(rows, (a) => a.year))}</td><td /></tr>}
            {rows.length === 0 && <tr><td colSpan={8} className="p-4 text-center text-neutral-500">Keine Artikel gefunden.</td></tr>}
          </tbody>
        </table>
      </div>
      {general > 0 && !filtered && <p className="text-sm text-neutral-400">Dazu kommen {eur(general)} im Jahr für Abos, die zu keinem Gerät gehören.</p>}
      <p className="text-xs text-neutral-500">Geschätzte Werte kommen aus den <Link href="/backoffice/kalkulation/vorgaben" className="text-amber-400">Vorgaben des Kostenrechners</Link>. Kosten je Vermietungstag oder Einsatz stehen nur in der letzten Spalte, weil sie erst durch Jobs entstehen.</p>
    </Page>
  );
}
