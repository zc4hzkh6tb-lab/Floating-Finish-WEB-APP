import { requireArea } from "@/lib/gate";
import { articleRows } from "@/lib/articleRows";
import { PinButton } from "../../Favorites";
import { ArticleTable } from "./ArticleTable";

export const dynamic = "force-dynamic";
export const metadata = { title: "Artikeltabelle" };

export default async function ArticleTablePage() {
  const { level } = await requireArea("material");
  const { rows, cats } = await articleRows();
  return (
    <div className="px-4 py-5 lg:py-8">
      <h1 className="flex items-center gap-1 text-2xl font-bold">Artikeltabelle<PinButton title="Artikeltabelle" /></h1>
      <ArticleTable rows={rows} cats={cats} level={level} />
    </div>
  );
}
