import Link from "next/link";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { fundingFor, reducePriceText } from "@/lib/funding";
import { loadFunding } from "@/lib/fundingDb";
import { eur } from "@/lib/labels";
import { saveSeries } from "../../actions";
import { saveFunding } from "../../funding-actions";
import { Card, L, NewTitle, Page, SaveButton } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Serien" };

export default async function SerienPage() {
  await requireArea("buchungstool");
  const [items, c, packages] = await Promise.all([
    prisma.series.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { _count: { select: { contacts: true } } } }),
    loadFunding(),
    prisma.package.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" }, select: { id: true, code: true, name: true, priceCategory: true } }),
  ]);
  const sum = (pkg: string, code: string, days: number) => fundingFor(c, pkg, Array.from({ length: days }, () => [code])).total;
  const rows = packages.flatMap((p) => items.filter((s) => s.active && sum(p.code, s.code, 1) > 0).map((s) => ({ p, s })));
  return (
    <Page title="Serien" intro="Alles zu einer Rennserie an einem Ort: Name und Farbe, Zuschuss, Vorgaben für den Kunden, Kontrolle im Job und Ansprechpartner. Klicke auf eine Serie, um sie zu bearbeiten.">
      <div className="space-y-2">
        {items.map((s) => (
          <Link key={s.id} href={`/backoffice/stammdaten/serien/${s.id}`} className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-neutral-700 p-4 hover:border-amber-500 ${s.active ? "" : "opacity-60"}`}>
            <span className="size-3 shrink-0 rounded-full" style={{ background: s.color }} />
            <span className="font-semibold">{s.name}</span>
            <span className="text-sm text-neutral-400">{[s.active ? null : "inaktiv", s.funds ? "gibt Zuschuss" : "kein Zuschuss", s.rules ? "Vorgaben hinterlegt" : null, s.minCameras || s.minSpeakers || s.checkItems.length ? "Kontrolle aktiv" : null, s._count.contacts ? `${s._count.contacts} Ansprechpartner` : null].filter(Boolean).join(" · ")}</span>
            <span className="ml-auto text-amber-400">Bearbeiten</span>
          </Link>
        ))}
      </div>
      <Card>
        <NewTitle>Neue Serie</NewTitle>
        <form action={saveSeries} className="flex flex-wrap items-end gap-3">
          <L label="Name" className="min-w-48 flex-1"><input name="name" className="input" required /></L>
          <L label="Kürzel (optional)"><input name="code" className="input w-32" /></L>
          <L label="Farbe"><input type="color" name="color" defaultValue="#f59e0b" className="h-10 w-16 cursor-pointer rounded border border-neutral-700 bg-neutral-900" /></L>
          <L label="Reihenfolge"><input name="sortOrder" type="number" defaultValue={items.length} className="input w-24" /></L>
          <SaveButton label="Hinzufügen" />
        </form>
      </Card>
      <Card title="Zuschüsse: gilt für alle Serien">
        <form action={saveFunding} key={JSON.stringify([c.sameDay, c.show, c.sizes, c.packages])} className="space-y-5">
          <div>
            <h3 className="mb-2 text-sm font-semibold">Welches Paket hat welche Größe?</h3>
            <div className="grid gap-3 sm:grid-cols-2">{c.sizes.map((z) => <L key={z.id} label="Name der Größe"><input name={`name_${z.id}`} defaultValue={z.name} className="input" /></L>)}</div>
            <div className="mt-3 space-y-2">
              {packages.map((p) => (
                <div key={p.id} className="grid items-center gap-1 sm:grid-cols-2 sm:gap-3">
                  <div><span className="font-semibold">{p.name}</span> <span className="text-xs text-neutral-400">{p.priceCategory}</span></div>
                  <select name={`size_${p.id}`} aria-label={`Größe von ${p.name}`} defaultValue={c.packages[p.code] ?? ""} className="input"><option value="">keine Subvention</option>{c.sizes.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select>
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-2 text-sm">
            <h3 className="font-semibold">Mehrere Serien am selben Tag</h3>
            <label className="flex items-start gap-2"><input type="radio" name="sameDay" value="HOECHSTE" defaultChecked={c.sameDay === "HOECHSTE"} className="mt-0.5 size-4 accent-amber-500" /><span>Nur der höchste Zuschuss zählt.</span></label>
            <label className="flex items-start gap-2"><input type="radio" name="sameDay" value="ALLE" defaultChecked={c.sameDay === "ALLE"} className="mt-0.5 size-4 accent-amber-500" /><span>Alle Zuschüsse werden zusammengezählt.</span></label>
          </div>
          <div className="space-y-2 text-sm">
            <h3 className="font-semibold">Was sieht der Kunde?</h3>
            <label className="flex items-start gap-2"><input type="radio" name="show" value="BETRAG" defaultChecked={c.show === "BETRAG"} className="mt-0.5 size-4 accent-amber-500" /><span>Den Betrag für jeden Tag. In Angebot und Rechnung steht die Subvention als eigene Zeile mit Minus.</span></label>
            <label className="flex items-start gap-2"><input type="radio" name="show" value="HINWEIS" defaultChecked={c.show === "HINWEIS"} className="mt-0.5 size-4 accent-amber-500" /><span>Nur den Hinweis, dass die Subvention eingerechnet ist. In Angebot und Rechnung steht der Paketpreis nach Abzug.</span></label>
          </div>
          <SaveButton />
        </form>
      </Card>
      {rows.length > 0 && (
        <Card title="So rechnet das System">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-neutral-400"><tr><th className="p-2">Paket</th><th className="p-2">Serie</th><th className="p-2">Preis ohne</th><th className="p-2">Preis mit Subvention</th><th className="p-2 text-right">Zuschuss 1 Tag</th><th className="p-2 text-right">2 Tage</th><th className="p-2 text-right">3 Tage</th></tr></thead>
              <tbody>
                {rows.map(({ p, s }) => (
                  <tr key={p.id + s.id} className="border-t border-neutral-800">
                    <td className="p-2 font-semibold">{p.name}</td>
                    <td className="p-2">{s.name}</td>
                    <td className="p-2">{p.priceCategory}</td>
                    <td className="p-2">{reducePriceText(p.priceCategory, sum(p.code, s.code, 1)) ?? <span className="text-amber-300">wird erst im Angebot abgezogen</span>}</td>
                    {[1, 2, 3].map((d) => <td key={d} className="p-2 text-right">{eur(sum(p.code, s.code, d))}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-neutral-500">Auf der Buchungsseite senkt der Zuschuss des ersten Veranstaltungstags den Paketpreis. Das klappt nur, wenn dort genau ein Betrag steht, zum Beispiel „ab 2.000 €“. Im Angebot zählt die Summe für alle Tage.</p>
        </Card>
      )}
    </Page>
  );
}
