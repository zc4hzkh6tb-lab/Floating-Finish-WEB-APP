import "server-only";
import { prisma } from "./db";
import { categoryTree } from "./articles";
import { stockOverview } from "./stock";
import { POS_KINDS, type PosKind } from "./positions";

export type DocLine = {
  number: string | null;
  name: string;
  description: string | null;
  kind: string;
  quantity: number;
  unit: string;
  days: number;
  unitPrice: number;
  rentIn: boolean;
  category: string;
  storage: string | null;
  weightKg: number | null; // je Stück
  volumeL: number | null; // je Stück
  level?: number; // Unterposition
  bundle?: boolean;
};
export type DocData = {
  job: { number: number; eventName: string; organizer: string; contactName: string; contactEmail: string | null; contactPhone: string | null; location: string; days: string[]; address: string[] };
  lines: DocLine[];
  supplier?: { name: string; contactName: string | null; address: string[]; email: string | null; phone: string | null } | null;
};

/** Stand eines Jobs als Dokument einfrieren, damit spätere Änderungen das Dokument nicht verändern. */
export async function snapshot(bookingId: string, type: string, supplierId: string | null): Promise<DocData> {
  const [b, tree, supplier] = await Promise.all([
    prisma.bookingRequest.findUniqueOrThrow({
      where: { id: bookingId },
      include: { days: { orderBy: { date: "asc" } }, organizerRef: true, positions: { orderBy: { sortOrder: "asc" }, include: { article: true } } },
    }),
    categoryTree(),
    supplierId ? prisma.supplier.findUnique({ where: { id: supplierId } }) : null,
  ]);
  const vol = (a: { lengthCm: number | null; widthCm: number | null; heightCm: number | null } | null) => (a?.lengthCm && a.widthCm && a.heightCm ? (a.lengthCm * a.widthCm * a.heightCm) / 1000 : null);
  const byId = new Map(b.positions.map((p) => [p.id, p]));
  const lvl = (p: (typeof b.positions)[number]) => { let n = 0; for (let q = p.parentId ? byId.get(p.parentId) : undefined; q && n < 10; q = q.parentId ? byId.get(q.parentId) : undefined) n++; return n; };
  const catOf = (p: (typeof b.positions)[number]) => (p.article?.categoryId && tree.byId.get(p.article.categoryId)?.path) || (POS_KINDS[p.kind as PosKind]?.label ?? "Sonstiges");
  let lines: DocLine[] = b.positions.map((p) => {
    const parent = p.parentId ? byId.get(p.parentId) : undefined;
    const inBundle = p.bundleChild && parent?.article?.isBundle;
    const isBundle = !!p.article?.isBundle;
    return {
      number: p.number,
      name: p.name,
      description: p.description,
      kind: p.kind,
      quantity: p.quantity,
      unit: p.unit,
      days: p.days,
      unitPrice: p.unitPrice,
      rentIn: p.rentIn,
      // Bundle-Teile bleiben in der Packliste beim Bundle
      category: inBundle && parent ? catOf(parent) : catOf(p),
      storage: p.article?.storage ?? null,
      // Bundle mit eigenem (überschriebenem) Gewicht/Maß zählt selbst, sonst zählen die Teile
      weightKg: isBundle ? (p.article?.weightKg ?? null) : inBundle && parent?.article?.weightKg != null ? null : (p.article?.weightKg ?? null),
      volumeL: isBundle ? vol(p.article) : inBundle && parent && vol(parent.article) != null ? null : vol(p.article),
      level: lvl(p),
      bundle: isBundle,
    };
  });
  const physical = (l: DocLine) => l.kind === "ARTICLE" || l.kind === "RENT_FREE";
  if (type === "LIEFERSCHEIN" || type === "PACKLISTE") lines = lines.filter(physical);
  if (type === "ZUMIETANFRAGE") {
    // markierte Zumiete-Positionen plus Fehlmengen aus dem Bestand
    const short = (await stockOverview()).shortages.get(bookingId) ?? [];
    const rent = lines.filter((l) => physical(l) && l.rentIn);
    for (const s of short) {
      const base = lines.find((l) => l.kind === "ARTICLE" && l.number === s.number && !l.rentIn);
      if (base) rent.push({ ...base, quantity: s.need - s.have, rentIn: true, description: "Fehlmenge aus eigenem Bestand" });
    }
    lines = rent;
  }
  const org = b.organizerRef;
  return {
    job: {
      number: b.number,
      eventName: b.eventName,
      organizer: b.organizer,
      contactName: b.contactName,
      contactEmail: b.contactEmail,
      contactPhone: b.contactPhone,
      location: b.eventLocation,
      days: b.days.map((d) => `${d.date.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" })} ${d.startTime}–${d.endTime}`),
      address: org ? [org.name, org.contactName, org.street, [org.zip, org.city].filter(Boolean).join(" "), org.country].filter((x): x is string => !!x) : [b.organizer, b.contactName],
    },
    lines,
    supplier: supplier ? { name: supplier.name, contactName: supplier.contactName, email: supplier.email, phone: supplier.phone, address: [supplier.street, [supplier.zip, supplier.city].filter(Boolean).join(" "), supplier.country].filter((x): x is string => !!x) } : null,
  };
}
