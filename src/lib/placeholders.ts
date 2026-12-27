import "server-only";
import { prisma } from "./db";
import { setContents, setKind } from "./sets";
import { availabilityFor, countedPositions } from "./stock";

export type Pick = { articleId: string; quantity: number };

/**
 * Geräte für Platzhalter eines Jobs wählen: nur vom Standort des Teams und nur, was an den VA-Tagen noch frei ist.
 * Was nicht besetzt werden kann, kommt als Platzhalter zurück. Mehrere Aufrufe teilen sich den freien Bestand.
 * ignore: Positionen, die gerade neu besetzt werden und deshalb nicht als belegt zählen.
 */
export async function devicePicker(bookingId: string, ignore: string[] = []) {
  const [avail, rows] = await Promise.all([
    availabilityFor(bookingId),
    prisma.jobPosition.findMany({ where: { bookingId, kind: "ARTICLE", articleId: { not: null } }, select: { id: true, parentId: true, bundleChild: true, articleId: true, quantity: true, rentIn: true } }),
  ]);
  const { levels, site, have, other } = avail;
  const used = new Map<string, number>();
  const book = (id: string, n: number) => used.set(id, (used.get(id) ?? 0) + n);
  const skip = new Set(ignore);
  for (let found = true; found; ) {
    found = false;
    for (const r of rows) if (r.bundleChild && r.parentId && skip.has(r.parentId) && !skip.has(r.id)) { skip.add(r.id); found = true; }
  }
  for (const r of countedPositions(rows, levels.articles)) if (!r.rentIn && !skip.has(r.id)) book(r.articleId!, r.quantity);

  // Was ein Gerät belegt: sich selbst, bei losen Sets die Teile
  const parts = (id: string): [string, number][] => (setKind(levels.articles.get(id) ?? {}) === "loose" ? [...setContents(id, levels.articles, levels.items)] : [[id, 1]]);
  const free = (id: string) => {
    const p = parts(id);
    return p.length ? Math.max(0, Math.min(...p.map(([a, qty]) => Math.floor(((have[a] ?? 0) - (other[a] ?? 0) - (used.get(a) ?? 0)) / qty)))) : 0;
  };

  /** prefer: bisher eingesetzte Geräte bleiben, solange sie am Standort frei sind. */
  return (placeholderId: string, quantity: number, prefer: string[] = []): Pick[] => {
    const out: Pick[] = [];
    let left = quantity;
    if (site) {
      const devices = (levels.devices.get(placeholderId) ?? []).filter(levels.isSpread);
      const order = devices
        .map((id) => ({ id, kept: prefer.includes(id) ? 0 : 1, n: have[id] ?? 0, number: levels.articles.get(id)?.number ?? "" }))
        .sort((a, b) => a.kept - b.kept || b.n - a.n || a.number.localeCompare(b.number, "de"));
      for (const { id } of order) {
        const n = Math.min(left, free(id));
        if (n <= 0) continue;
        out.push({ articleId: id, quantity: n });
        for (const [a, qty] of parts(id)) book(a, n * qty);
        left -= n;
      }
    }
    if (left > 0) out.push({ articleId: placeholderId, quantity: left });
    return out;
  };
}
