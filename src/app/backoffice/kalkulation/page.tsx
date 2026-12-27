import Link from "next/link";
import type { ArticleKind } from "@prisma/client";
import { categoryTree } from "@/lib/articles";
import { numText } from "@/lib/costing";
import { loadCatalog } from "@/lib/costingDb";
import { requireArea } from "@/lib/gate";
import { ARTICLE_KIND, eur } from "@/lib/labels";
import { Filters } from "../Filters";
import { L, Page } from "../ui";
import { applySuggestions } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Kostenrechner" };

export default async function DevicesPage({ searchParams }: { searchParams: Promise<{ q?: string; cat?: string; kind?: string; zeige?: string }> }) {
  const { perms } = await requireArea("angebote");
  const sp = await searchParams;
  const [catalog, tree] = await Promise.all([loadCatalog(), categoryTree()]);
  const sub = (id: string): string[] => [id, ...(tree.byId.get(id)?.children.flatMap((c) => sub(c.id)) ?? [])];
  const cats = sp.cat ? new Set(sub(sp.cat)) : null;
  const q = sp.q?.toLowerCase();
  const all = catalog.articles.filter((a) => a.active && !a.isSet);
  const rows = all.filter(
    (a) =>
      (!q || `${a.number ?? ""} ${a.name}`.toLowerCase().includes(q)) &&
      (!cats || (a.categoryId && cats.has(a.categoryId))) &&
      (!sp.kind || a.kind === (sp.kind as ArticleKind)) &&
      (sp.zeige !== "neupreis" || a.cost == null) &&
      (sp.zeige !== "mietpreis" || a.rentalPrice == null) &&
      (sp.zeige !== "guenstig" || (a.rentalPrice != null && a.suggested != null && a.rentalPrice < a.suggested)),
  );
  const missing = all.filter((a) => a.cost == null).length;
  const canApply = perms.material === "EDIT" || perms.material === "REQUEST";
  return (
    <Page title="Einzelgeräte" intro="Welcher Mietpreis je Tag nötig ist, damit Anschaffung, Pflege, Wartung, Reparatur und Gewinn gedeckt sind. Ein Klick auf den Artikel öffnet den Rechner, dort lässt sich jeder Wert von Hand ändern.">
      {missing > 0 && <p className="text-sm text-amber-300">Bei {missing} von {all.length} Artikeln fehlt der Neupreis. Ohne ihn gibt es keinen Vorschlag. <Link href="?zeige=neupreis" className="underline">Diese anzeigen</Link></p>}
      <Filters active={[sp.cat, sp.kind, sp.zeige].filter(Boolean).length} search={<L label="Suche (Name, Nr.)" className="min-w-0 flex-1 lg:min-w-48"><input name="q" type="search" defaultValue={sp.q} className="input" /></L>}>
        <L label="Kategorie"><select name="cat" defaultValue={sp.cat ?? ""} className="input"><option value="">alle</option>{tree.flat.map((c) => <option key={c.id} value={c.id}>{c.path}</option>)}</select></L>
        <L label="Art"><select name="kind" defaultValue={sp.kind ?? ""} className="input"><option value="">alle</option>{Object.entries(ARTICLE_KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
        <L label="Zeigen"><select name="zeige" defaultValue={sp.zeige ?? ""} className="input"><option value="">alle</option><option value="neupreis">ohne Neupreis</option><option value="mietpreis">ohne Mietpreis</option><option value="guenstig">Mietpreis unter Vorschlag</option></select></L>
      </Filters>
      <form action={applySuggestions} className="space-y-3">
        <div className="overflow-x-auto rounded-xl border border-neutral-800">
          <table className="ff-cards w-full text-sm">
            <thead className="bg-neutral-900 text-left text-xs text-neutral-400">
              <tr>{canApply && <th className="w-8 p-2" />}<th className="p-2">Nr.</th><th className="p-2">Artikel</th><th className="p-2">Art</th><th className="p-2 text-right">Neupreis</th><th className="p-2 text-right">Kosten / Miettag</th><th className="p-2 text-right">Vorschlag / Tag</th><th className="p-2 text-right">Mietpreis jetzt</th></tr>
            </thead>
            <tbody>
              {rows.map((a) => {
                const low = a.rentalPrice != null && a.suggested != null && a.rentalPrice < a.suggested;
                return (
                  <tr key={a.id} className="border-t border-neutral-800">
                    {canApply && <td className="p-2">{a.suggested != null && a.suggested !== a.rentalPrice && <input type="checkbox" name="pick" value={`${a.id}|${numText(a.suggested)}`} aria-label={`Vorschlag für ${a.name} übernehmen`} className="size-4 accent-amber-500" />}</td>}
                    <td className="p-2 font-mono text-xs text-neutral-400">{a.number ?? "–"}</td>
                    <td className="ff-main p-2"><Link href={`/backoffice/kalkulation/geraete/${a.id}`} className="font-medium text-amber-400 hover:underline">{a.name}</Link></td>
                    <td className="p-2">{ARTICLE_KIND[a.kind]}</td>
                    <td className="p-2 text-right">{(a.costing?.newPrice ?? a.purchasePrice) != null ? eur((a.costing?.newPrice ?? a.purchasePrice)!) : <span className="text-amber-300">fehlt</span>}</td>
                    <td className="p-2 text-right">{a.cost != null ? eur(a.cost) : "–"}</td>
                    <td className="p-2 text-right font-semibold">{a.suggested != null ? eur(a.suggested) : "–"}</td>
                    <td className={`p-2 text-right ${low ? "text-red-400" : ""}`}>{a.rentalPrice != null ? eur(a.rentalPrice) : "–"}{low && <div className="text-xs">unter Vorschlag</div>}</td>
                  </tr>
                );
              })}
              {rows.length === 0 && <tr><td colSpan={8} className="p-4 text-center text-neutral-500">Keine Artikel gefunden.</td></tr>}
            </tbody>
          </table>
        </div>
        {canApply && <button className="btn-ghost">Angekreuzte Vorschläge als Mietpreis übernehmen</button>}
      </form>
    </Page>
  );
}
