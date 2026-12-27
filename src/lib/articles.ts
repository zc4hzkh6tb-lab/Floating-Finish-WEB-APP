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

/** Vergibt nacheinander freie Artikelnummern im Nummernkreis der Kategorie (oder der nächsthöheren mit Nummernkreis). */
export async function articleNumbers() {
  const [{ byId }, articles] = await Promise.all([categoryTree(), prisma.article.findMany({ select: { number: true } })]);
  const used = new Set(articles.map((a) => Number(a.number)).filter(Number.isFinite));
  const reserve = (number: string | null) => { if (number && Number.isFinite(Number(number))) used.add(Number(number)); };
  const next = (categoryId: string | null) => {
    let range: [number, number] = [90000, 98999];
    for (let c = categoryId ? byId.get(categoryId) : undefined; c; c = c.parentId ? byId.get(c.parentId) : undefined) {
      if (c.numberFrom != null) {
        range = [c.numberFrom, c.numberTo ?? c.numberFrom + 999];
        break;
      }
    }
    for (let n = range[0]; n <= range[1]; n++) if (!used.has(n)) { used.add(n); return String(n); }
    return null;
  };
  return { next, reserve };
}
export const nextArticleNumber = async (categoryId: string | null) => (await articleNumbers()).next(categoryId);

/** Nummer für freie Positionen und Pauschalen, liegt außerhalb aller Nummernkreise. */
export const DUMMY_NUMBER = "99999";

/** Anlagenteile, wie der Kunde sie sieht: Gerätearten statt Modelle, gleiche zusammengezählt. */
export function customerItems(items: { quantity: number; article: { name: string; standsFor?: { name: string } | null } }[]) {
  const sum = new Map<string, number>();
  for (const i of items) {
    const name = i.article.standsFor?.name ?? i.article.name;
    sum.set(name, (sum.get(name) ?? 0) + i.quantity);
  }
  return [...sum].map(([name, n]) => (n > 1 ? `${n} × ${name}` : name));
}
