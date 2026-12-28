import { requireArea } from "@/lib/gate";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { categoryTree } from "@/lib/articles";
import { SET_LABEL, setKind } from "@/lib/sets";
import { stockLevels } from "@/lib/stock";
import { saveArticle } from "../../lager-actions";
import { RowLink } from "../../RowLink";
import { Card, L, NewTitle, Page, SaveButton } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sets & feste Einheiten" };

const SECTIONS = [
  { kind: "loose", title: "Lose Sets", help: "Zum schnellen Buchen, z. B. Kamera mit Stativ, Akku und Kabeln. Die Teile bleiben auch einzeln voll buchbar.", stock: "Aus Bestand möglich" },
  { kind: "fixed", title: "Feste Einheiten", help: "Nur zusammen vermietbar, z. B. Kamerakoffer mit Kamera, Ladegerät und Monitor. Die Teile darin fehlen im einzeln buchbaren Bestand.", stock: "Einsatzbereit" },
] as const;

export default async function SetsPage() {
  await requireArea("material");
  const [sets, { stock }, tree] = await Promise.all([
    prisma.article.findMany({ where: { isBundle: true }, orderBy: [{ active: "desc" }, { number: "asc" }, { name: "asc" }], include: { bundleItems: { orderBy: { sortOrder: "asc" }, include: { article: { select: { name: true } } } } } }),
    stockLevels(),
    categoryTree(),
  ]);
  const n = (x: number) => x.toLocaleString("de-DE");
  return (
    <Page title="Sets & feste Einheiten" intro="Zusammenstellungen aus einzelnen Artikeln. Eine Zeile anklicken, um Teile, Anzahl oder Preis zu ändern." actions={<Link href="/backoffice/kalkulation/sets" className="btn-ghost">Mietpreise für Sets berechnen</Link>}>
      {SECTIONS.map((s) => {
        const list = sets.filter((a) => setKind(a) === s.kind);
        return (
          <section key={s.kind} className="space-y-2 pt-2">
            <h2 className="text-lg font-semibold">{s.title} ({list.length})</h2>
            <p className="text-sm text-neutral-400">{s.help}</p>
            <div className="overflow-x-auto rounded-xl border border-neutral-800">
              <table className="ff-cards w-full text-sm">
                <thead className="bg-neutral-900 text-left text-xs text-neutral-400">
                  <tr><th className="p-2">Nr.</th><th className="p-2">Name</th><th className="p-2">Inhalt</th><th className="p-2 text-right">{s.stock}</th><th className="p-2 text-right">Mietpreis / Tag</th></tr>
                </thead>
                <tbody>
                  {list.map((a) => (
                    <RowLink key={a.id} href={`/backoffice/inventar/${a.id}#set`} className={`border-t border-neutral-800 ${a.active ? "" : "opacity-50"}`}>
                      <td className="p-2 font-mono text-xs text-neutral-400">{a.number ?? "–"}</td>
                      <td className="ff-main p-2"><span className="font-medium text-amber-400">{a.name}</span>{a.internalName && <div className="text-xs text-neutral-500">{a.internalName}</div>}</td>
                      <td className="p-2 text-neutral-300">{a.bundleItems.map((i) => `${n(i.quantity)}× ${i.article.name}`).join(", ") || <span className="text-amber-300">noch keine Teile</span>}</td>
                      <td className="whitespace-nowrap p-2 text-right">{n(stock.get(a.id)?.have ?? 0)}{s.kind === "fixed" ? ` von ${n(stock.get(a.id)?.total ?? 0)}` : "×"}</td>
                      <td className="whitespace-nowrap p-2 text-right">{a.rentalPrice != null ? a.rentalPrice.toLocaleString("de-DE", { style: "currency", currency: "EUR" }) : "–"}</td>
                    </RowLink>
                  ))}
                  {list.length === 0 && <tr><td colSpan={5} className="p-4 text-center text-neutral-500">Noch nichts angelegt.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
      <Card>
        <NewTitle>Neu anlegen</NewTitle>
        <form action={saveArticle} className="grid gap-3 sm:grid-cols-4">
          <input type="hidden" name="unit" value="Set" />
          <L label="Name" className="sm:col-span-2"><input name="name" className="input" placeholder="z. B. Kamerakoffer 1" required /></L>
          <L label="Art"><select name="setKind" className="input"><option value="loose">{SET_LABEL.loose}</option><option value="fixed">{SET_LABEL.fixed}</option></select></L>
          <L label="Anzahl (nur bei fester Einheit)"><input name="quantity" type="number" min={0} defaultValue={1} className="input" /></L>
          <L label="Interne Bezeichnung"><input name="internalName" className="input" /></L>
          <L label="Kategorie"><select name="categoryId" className="input"><option value="">–</option>{tree.flat.map((c) => <option key={c.id} value={c.id}>{c.path}</option>)}</select></L>
          <L label="Mietpreis / Tag (€)"><input name="rentalPrice" className="input" /></L>
          <div className="flex items-end"><SaveButton label="Anlegen und Teile wählen" /></div>
        </form>
      </Card>
    </Page>
  );
}
