import { requireArea } from "@/lib/gate";
import { articleRows } from "@/lib/articleRows";
import { Back } from "../../ui";
import { ArticleTable } from "./ArticleTable";

export const dynamic = "force-dynamic";
export const metadata = { title: "Artikeltabelle" };

export default async function ArticleTablePage() {
  const { level } = await requireArea("material");
  const { rows, cats } = await articleRows();
  return (
    <div className="px-4 py-8">
      <h1 className="text-2xl font-bold">Artikeltabelle</h1>
      <div className="mt-1 text-sm text-neutral-400"><Back href="/backoffice/inventar" label="Inventar" /></div>
      <ArticleTable rows={rows} cats={cats} level={level} />
    </div>
  );
}
