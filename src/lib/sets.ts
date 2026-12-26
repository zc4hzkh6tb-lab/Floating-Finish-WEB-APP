// Sets aus mehreren Artikeln (geteilt von Server und Client).
// Loses Set: isBundle. Hat keinen eigenen Bestand, gezählt werden die Teile; diese bleiben einzeln buchbar.
// Feste Einheit: isBundle + bundleFixed. Hat eigenen Bestand (Anzahl Koffer); ihre Teile sind gebunden und nicht einzeln buchbar.

type SetFlags = { isBundle?: boolean; bundleFixed?: boolean };
export type SetKind = "none" | "loose" | "fixed";
export const SET_LABEL: Record<SetKind, string> = { none: "Einzelartikel", loose: "Loses Set", fixed: "Feste Einheit" };
export const setKind = (a: SetFlags): SetKind => (!a.isBundle ? "none" : a.bundleFixed ? "fixed" : "loose");
export const setFlags = (k: string) => ({ isBundle: k === "loose" || k === "fixed", bundleFixed: k === "fixed" });

type PosNode = { id: string; parentId: string | null; bundleChild: boolean; articleId: string | null };
/** Steckt die Position in einer festen Einheit? Dann zählt nur die Einheit gegen den Bestand. */
export function inFixedUnit(row: PosNode, rows: Map<string, PosNode>, isFixed: (articleId: string) => boolean) {
  const seen = new Set<string>();
  for (let r: PosNode | undefined = row; r?.bundleChild && r.parentId && !seen.has(r.id); ) {
    seen.add(r.id);
    r = rows.get(r.parentId);
    if (r?.articleId && isFixed(r.articleId)) return true;
  }
  return false;
}

type SetArticle = { id: string; isBundle: boolean; bundleFixed: boolean };
type SetItem = { bundleId: string; articleId: string; quantity: number };

/** Inhalt eines Sets bis auf die Artikel mit eigenem Bestand (Einzelartikel und feste Einheiten); lose Sets darin werden aufgelöst. */
export function setContents(id: string, articles: Map<string, SetArticle>, items: Map<string, SetItem[]>) {
  const out = new Map<string, number>();
  const walk = (bundleId: string, factor: number, path: string[]) => {
    for (const i of items.get(bundleId) ?? []) {
      const a = articles.get(i.articleId);
      if (!a || path.includes(a.id)) continue;
      if (setKind(a) === "loose") walk(a.id, factor * i.quantity, [...path, a.id]);
      else out.set(a.id, (out.get(a.id) ?? 0) + factor * i.quantity);
    }
  };
  walk(id, 1, [id]);
  return out;
}

/** Enthält das Set den gesuchten Artikel, auch über mehrere Ebenen? Verhindert Sets, die sich selbst enthalten. */
export function setContains(id: string, wanted: string, items: Map<string, SetItem[]>, seen = new Set<string>()): boolean {
  if (seen.has(id)) return false;
  seen.add(id);
  return (items.get(id) ?? []).some((i) => i.articleId === wanted || setContains(i.articleId, wanted, items, seen));
}

export function itemsByBundle<T extends SetItem>(items: T[]) {
  const m = new Map<string, T[]>();
  for (const i of items) m.set(i.bundleId, [...(m.get(i.bundleId) ?? []), i]);
  return m;
}
