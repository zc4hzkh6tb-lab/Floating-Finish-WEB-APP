import Link from "next/link";
import { setCalc } from "@/lib/costing";
import { loadCatalog } from "@/lib/costingDb";
import { requireArea } from "@/lib/gate";
import { eur } from "@/lib/labels";
import { Page } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sets & Anlagen kalkulieren" };

export default async function SetsPage() {
  await requireArea("angebote");
  const catalog = await loadCatalog();
  const calc = (ref: string, name: string, parts: ReturnType<typeof catalog.partsOf>, costing: Parameters<typeof setCalc>[1] | null, price: number | null) => ({ ref, name, price, parts: parts.length, ...setCalc(parts, costing ?? {}, catalog.rules) });
  const groups = [
    { title: "Anlagen", empty: "Noch keine Anlagen angelegt.", rows: catalog.rigs.filter((r) => r.active).map((r) => calc(`r-${r.id}`, r.name, r.parts, r.costing, r.costing?.price ?? null)) },
    { title: "Sets & feste Einheiten", empty: "Noch keine Sets mit Teilen angelegt.", rows: catalog.articles.filter((a) => a.active && a.isSet).map((a) => calc(`a-${a.id}`, a.name, catalog.partsOf(a.bundleItems), a.costing, a.rentalPrice)) },
  ];
  return (
    <Page title="Sets & Anlagen" intro="Ein sinnvoller Gesamtpreis statt der Summe aller Einzelmieten. Der Vorschlag zieht den Set-Nachlass ab, geht aber nie unter die Kosten plus Mindestgewinn.">
      {groups.map((g) => (
        <section key={g.title}>
          <h2 className="mb-2 text-lg font-semibold">{g.title}</h2>
          <div className="overflow-x-auto rounded-xl border border-neutral-800">
            <table className="w-full text-sm">
              <thead className="bg-neutral-900 text-left text-xs text-neutral-400"><tr><th className="p-2">Name</th><th className="p-2 text-right">Teile</th><th className="p-2 text-right">Summe Einzelmieten</th><th className="p-2 text-right">Kosten / Miettag</th><th className="p-2 text-right">Vorschlag / Tag</th><th className="p-2 text-right">Preis jetzt</th></tr></thead>
              <tbody>
                {g.rows.map((r) => (
                  <tr key={r.ref} className="border-t border-neutral-800">
                    <td className="p-2"><Link href={`/backoffice/kalkulation/sets/${r.ref}`} className="font-medium text-amber-400 hover:underline">{r.name}</Link>{r.noCost > 0 && <div className="text-xs text-amber-300">unvollständig: {r.noCost} Artikel ohne Neupreis</div>}</td>
                    <td className="p-2 text-right">{r.parts}</td>
                    <td className="p-2 text-right">{eur(r.sum)}</td>
                    <td className="p-2 text-right">{eur(r.cost)}</td>
                    <td className="p-2 text-right font-semibold">{r.suggested != null ? eur(r.suggested) : "–"}</td>
                    <td className="p-2 text-right">{r.price != null ? eur(r.price) : "–"}</td>
                  </tr>
                ))}
                {g.rows.length === 0 && <tr><td colSpan={6} className="p-4 text-center text-neutral-500">{g.empty}</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </Page>
  );
}
