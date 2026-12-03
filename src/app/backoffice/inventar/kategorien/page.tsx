import { requireArea } from "@/lib/gate";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { categoryTree, type CatNode } from "@/lib/articles";
import { deleteArticleCategory, saveArticleCategory } from "../../lager-actions";
import { Back, Card, L, NewTitle, Page } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Artikelkategorien" };

export default async function CategoriesPage() {
  await requireArea("material");
  const [{ roots, flat }, counts] = await Promise.all([
    categoryTree(),
    prisma.article.groupBy({ by: ["categoryId"], _count: true }),
  ]);
  const count = new Map(counts.map((c) => [c.categoryId, c._count]));
  const Parent = ({ value, self, form }: { value?: string | null; self?: string; form?: string }) => (
    <select name="parentId" form={form} defaultValue={value ?? ""} className="input !py-1">
      <option value="">– oberste Ebene –</option>
      {flat.filter((c) => c.id !== self && !c.path.includes(`${flat.find((x) => x.id === self)?.path ?? "§"} ›`)).map((c) => <option key={c.id} value={c.id}>{c.path}</option>)}
    </select>
  );
  const Row = ({ n, depth }: { n: CatNode; depth: number }) => (
    <>
      <tr className="border-t border-neutral-800">
        <td className="p-2" style={{ paddingLeft: 8 + depth * 22 }}>
          <form action={saveArticleCategory} id={`c${n.id}`} className="flex items-center gap-2">
            <input type="hidden" name="id" value={n.id} />
            <span className="text-neutral-500">{n.children.length ? "📂" : "📁"}</span>
            <input name="name" defaultValue={n.name} className="input !w-48 !py-1" />
          </form>
        </td>
        <td className="p-2"><Parent value={n.parentId} self={n.id} form={`c${n.id}`} /></td>
        <td className="p-2"><div className="flex items-center gap-1"><input form={`c${n.id}`} name="numberFrom" type="number" defaultValue={n.numberFrom ?? ""} className="input !w-24 !py-1" />–<input form={`c${n.id}`} name="numberTo" type="number" defaultValue={n.numberTo ?? ""} className="input !w-24 !py-1" /></div></td>
        <td className="p-2"><input form={`c${n.id}`} name="sortOrder" type="number" defaultValue={n.sortOrder} className="input !w-16 !py-1" /></td>
        <td className="p-2 text-right"><Link href={`/backoffice/inventar?kat=${n.id}`} className="text-amber-400 hover:underline">{count.get(n.id) ?? 0}</Link></td>
        <td className="p-2 text-right whitespace-nowrap">
          <button form={`c${n.id}`} className="text-xs text-amber-400">speichern</button>
          <form action={deleteArticleCategory} className="ml-3 inline"><input type="hidden" name="id" value={n.id} /><button className="text-xs text-red-400">×</button></form>
        </td>
      </tr>
      {n.children.map((c) => <Row key={c.id} n={c} depth={depth + 1} />)}
    </>
  );
  return (
    <Page title="Artikelkategorien" intro={<><Back href="/backoffice/inventar" label="Inventar" /> Kategorien als Baum, z. B. Kabel › Videokabel › SDI. Jede Kategorie kann einen Nummernkreis haben; neue Artikel bekommen automatisch die nächste freie Nummer daraus. Unterkategorien ohne eigenen Nummernkreis nutzen den der Oberkategorie. Freie Positionen im Job bekommen 99999.</>}>
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead className="bg-neutral-900 text-left text-xs text-neutral-400">
            <tr><th className="p-2">Kategorie</th><th className="p-2">liegt unter</th><th className="p-2">Nummernkreis</th><th className="p-2">Reihenf.</th><th className="p-2 text-right">Artikel</th><th className="p-2" /></tr>
          </thead>
          <tbody>
            {roots.map((r) => <Row key={r.id} n={r} depth={0} />)}
          </tbody>
        </table>
      </div>
      <Card>
        <NewTitle>Neue Kategorie</NewTitle>
        <form action={saveArticleCategory} className="grid gap-3 sm:grid-cols-5">
          <L label="Name"><input name="name" className="input" required /></L>
          <L label="liegt unter" className="sm:col-span-2"><Parent /></L>
          <L label="Nummer von"><input name="numberFrom" type="number" className="input" /></L>
          <L label="bis"><input name="numberTo" type="number" className="input" /></L>
          <div><button className="btn-primary">Anlegen</button></div>
        </form>
      </Card>
    </Page>
  );
}
