import "server-only";
import { prisma } from "./db";
import { categoryTree } from "./articles";
import { numText, type ArticleRow, type CatRef } from "./articleTable";
import { ARTICLE_KIND } from "./labels";
import { setKind } from "./sets";
import { stockLevels } from "./stock";
import { TRACKING, type Tracking } from "./tracking";

export const YEAR_DAYS = 365;
/** Jährliche Prüfung, die für den ganzen Artikel gilt (nicht nur für ein einzelnes Gerät). */
export const YEARLY = { intervalDays: YEAR_DAYS, unitId: null };

/** Alle aktiven Artikel als Tabellenzeilen, für Artikeltabelle und CSV-Export. */
export async function articleRows(): Promise<{ rows: ArticleRow[]; cats: CatRef[] }> {
  const [articles, tree, { stock }] = await Promise.all([
    prisma.article.findMany({ where: { active: true, placeholder: false }, orderBy: [{ number: "asc" }, { name: "asc" }], include: { maintenance: { where: { ...YEARLY, active: true }, orderBy: { nextDue: "asc" }, take: 1 } } }),
    categoryTree(),
    stockLevels(),
  ]);
  const rows = articles.map((a): ArticleRow => {
    const set = setKind(a);
    const due = a.maintenance[0];
    return {
      id: a.id,
      set,
      cells: {
        manufacturer: a.manufacturer ?? "", name: a.name, internalName: a.internalName ?? "", number: a.number ?? "",
        category: (a.categoryId && tree.byId.get(a.categoryId)?.path) || "", kind: ARTICLE_KIND[a.kind], quantity: set === "loose" ? "" : String(stock.get(a.id)?.total ?? a.quantity), tracking: set === "loose" ? "" : TRACKING[a.tracking as Tracking],
        weightKg: numText(a.weightKg), lengthCm: numText(a.lengthCm), widthCm: numText(a.widthCm), heightCm: numText(a.heightCm), powerW: numText(a.powerW), voltage: a.voltage ?? "",
        yearly: due ? "ja" : "", nextDue: due?.nextDue.toISOString().slice(0, 10) ?? "",
        model: a.model ?? "", unit: a.unit, storage: a.storage ?? "", purchasePrice: numText(a.purchasePrice), rentalPrice: numText(a.rentalPrice), salePrice: numText(a.salePrice), notes: a.notes ?? "",
      },
    };
  });
  return { rows, cats: tree.flat.map((c) => ({ id: c.id, name: c.name, path: c.path })) };
}
