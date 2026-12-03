import "server-only";
import { prisma } from "./db";

export type CatNode = { id: string; name: string; parentId: string | null; numberFrom: number | null; numberTo: number | null; sortOrder: number; children: CatNode[]; path: string };

/** Alle Artikelkategorien als Baum (sortiert) plus Pfad-Namen wie „Kabel › Videokabel › SDI“. */
export async function categoryTree() {
  const cats = await prisma.articleCategory.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
  const nodes = new Map<string, CatNode>(cats.map((c) => [c.id, { ...c, children: [], path: c.name }]));
  const roots: CatNode[] = [];
  for (const n of nodes.values()) {
    const p = n.parentId ? nodes.get(n.parentId) : undefined;
    if (p) p.children.push(n);
    else roots.push(n);
  }
  const setPath = (n: CatNode, prefix: string) => {
    n.path = prefix ? `${prefix} › ${n.name}` : n.name;
    n.children.forEach((c) => setPath(c, n.path));
  };
  roots.forEach((r) => setPath(r, ""));
  const flat: CatNode[] = [];
  const walk = (list: CatNode[]) => list.forEach((n) => { flat.push(n); walk(n.children); });
  walk(roots);
  return { roots, flat, byId: nodes };
}

/** Nächste freie Artikelnummer im Nummernkreis der Kategorie (oder der nächsthöheren mit Nummernkreis). */
export async function nextArticleNumber(categoryId: string | null) {
  const { byId } = await categoryTree();
  let range: [number, number] = [90000, 98999];
  for (let c = categoryId ? byId.get(categoryId) : undefined; c; c = c.parentId ? byId.get(c.parentId) : undefined) {
    if (c.numberFrom != null) {
      range = [c.numberFrom, c.numberTo ?? c.numberFrom + 999];
      break;
    }
  }
  const used = new Set((await prisma.article.findMany({ select: { number: true } })).map((a) => Number(a.number)).filter(Number.isFinite));
  for (let n = range[0]; n <= range[1]; n++) if (!used.has(n)) return String(n);
  return null;
}

/** Nummer für freie Positionen und Pauschalen, liegt außerhalb aller Nummernkreise. */
export const DUMMY_NUMBER = "99999";
