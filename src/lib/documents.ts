import "server-only";
import { prisma } from "./db";
import { categoryTree } from "./articles";
import { stockOverview } from "./stock";
import { POS_KINDS, customerName, type PosKind } from "./positions";
import { inFixedUnit } from "./sets";
import { mergeFunding } from "./funding";
import { loadFunding } from "./fundingDb";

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
  fixed?: boolean; // feste Einheit
  inSetWeight?: boolean; // Gewicht steckt schon im Set
  inUnit?: boolean; // Teil einer festen Einheit
  hidden?: boolean; // nicht auf Kundendokumente
  includedQty?: number; // in der Anlage enthalten
  discount?: number; // Rabatt %
  broughtBy?: string; // bringt diese Person mit, wird nicht im Lager gepackt
};
export type DocData = {
  job: { number: number; eventName: string; organizer: string; contactName: string; contactEmail: string | null; contactPhone: string | null; location: string; days: string[]; address: string[]; owner?: string | null; updatedAt?: string | null };
  lines: DocLine[];
  supplier?: { name: string; contactName: string | null; address: string[]; email: string | null; phone: string | null } | null;
};

/** Stand eines Jobs als Dokument einfrieren, damit spätere Änderungen das Dokument nicht verändern. */
export async function snapshot(bookingId: string, type: string, supplierId: string | null): Promise<DocData> {
  const [b, tree, supplier] = await Promise.all([
    prisma.bookingRequest.findUniqueOrThrow({
      where: { id: bookingId },
      include: { days: { orderBy: { date: "asc" } }, organizerRef: true, owner: true, positions: { orderBy: { sortOrder: "asc" }, include: { article: { include: { standsFor: { select: { name: true } } } }, placeholder: { select: { name: true } }, fromSite: { select: { name: true } }, staffRequest: { select: { task: true, user: { select: { name: true } } } } } } },
    }),
    categoryTree(),
    supplierId ? prisma.supplier.findUnique({ where: { id: supplierId } }) : null,
  ]);
  const vol = (a: { lengthCm: number | null; widthCm: number | null; heightCm: number | null } | null) => (a?.lengthCm && a.widthCm && a.heightCm ? (a.lengthCm * a.widthCm * a.heightCm) / 1000 : null);
  const byId = new Map(b.positions.map((p) => [p.id, p]));
  const lvl = (p: (typeof b.positions)[number]) => { let n = 0; for (let q = p.parentId ? byId.get(p.parentId) : undefined; q && n < 10; q = q.parentId ? byId.get(q.parentId) : undefined) n++; return n; };
  const catOf = (p: (typeof b.positions)[number]) => (p.article?.categoryId && tree.byId.get(p.article.categoryId)?.path) || (POS_KINDS[p.kind as PosKind]?.label ?? "Sonstiges");
  const hiddenSet = new Set<string>();
  for (const p of b.positions) if (p.hidden || (p.parentId && hiddenSet.has(p.parentId))) hiddenSet.add(p.id);
  // Eigenes Gewicht/Maß eines Sets ersetzt die Angaben aller Teile darin
  type P = (typeof b.positions)[number];
  const inOwn = (p: P, has: (a: P["article"]) => boolean) => { for (let q: P | undefined = p, n = 0; q?.bundleChild && q.parentId && n < 10; n++) { q = byId.get(q.parentId); if (q?.article?.isBundle && has(q.article)) return true; } return false; };
  const fixedIds = new Set(b.positions.filter((p) => p.article?.isBundle && p.article.bundleFixed).map((p) => p.articleId!));
  // Platzhalter für Personen mit eigenem Material: nur noch offene Plätze gehören auf die Packliste
  const seats = (p: P) => (p.article?.crewPositionId ? p.quantity - new Set(b.positions.filter((c) => c.parentId === p.id && c.staffRequestId).map((c) => c.staffRequestId)).size : null);
  const lieferung = type === "LIEFERSCHEIN" || type === "PACKLISTE";
  const source = !lieferung ? b.positions : b.positions.filter((p) => (type === "PACKLISTE" || !p.staffRequestId) && (seats(p) === null || (type === "PACKLISTE" && seats(p)! > 0)));
  let lines: DocLine[] = source.map((p) => {
    const parent = p.parentId ? byId.get(p.parentId) : undefined;
    const inBundle = p.bundleChild && parent?.article?.isBundle;
    const isBundle = !!p.article?.isBundle;
    return {
      number: p.number,
      name: type === "AUFTRAGSBESTAETIGUNG" || type === "RECHNUNG" ? customerName(p) : p.name,
      description: lieferung && seats(p) !== null ? "Person noch nicht zugesagt" : p.description,
      kind: p.kind,
      quantity: lieferung ? (seats(p) ?? p.quantity) : p.quantity,
      unit: p.unit,
      days: p.days,
      unitPrice: p.unitPrice,
      rentIn: p.rentIn,
      // Bundle-Teile bleiben in der Packliste beim Bundle
      category: p.staffRequest ? `Bringt ${p.staffRequest.user.name} mit (${p.staffRequest.task})` : inBundle && parent ? catOf(parent) : catOf(p),
      storage: [p.fromSite?.name, p.article?.storage].filter(Boolean).join(", ") || null,
      // Bundle mit eigenem (überschriebenem) Gewicht/Maß zählt selbst, sonst zählen die Teile
      weightKg: inOwn(p, (a) => a?.weightKg != null) ? null : (p.article?.weightKg ?? null),
      volumeL: inOwn(p, (a) => vol(a) != null) ? null : vol(p.article),
      level: Math.max(0, lvl(p) - (p.staffRequest ? 1 : 0)),
      broughtBy: p.staffRequest?.user.name,
      bundle: isBundle,
      fixed: isBundle && !!p.article?.bundleFixed,
      inSetWeight: inOwn(p, (a) => a?.weightKg != null),
      inUnit: inFixedUnit(p, byId, (id) => fixedIds.has(id)),
      hidden: hiddenSet.has(p.id),
      includedQty: p.includedQty,
      discount: p.discount,
    };
  });
  const physical = (l: DocLine) => l.kind === "ARTICLE" || l.kind === "RENT_FREE";
  if (type === "LIEFERSCHEIN" || type === "PACKLISTE") lines = lines.filter(physical);
  const priced = (l: DocLine) => !["HEADING", "SUBTOTAL", "NOTE"].includes(l.kind);
  if (type !== "AUFTRAGSBESTAETIGUNG" && type !== "RECHNUNG") lines = lines.filter((l) => l.kind !== "FUNDING");
  if (type === "ANFRAGE") lines = lines.filter((l) => !l.hidden);
  if (type === "AUFTRAGSBESTAETIGUNG" || type === "RECHNUNG") {
    // Kundendokumente: interne Positionen weg, Anlagenmenge nicht berechnen, Preis-0-Material nur als Info
    lines = lines
      .filter((l) => !l.hidden)
      .map((l) => (priced(l) && l.includedQty ? { ...l, quantity: Math.max(0, l.quantity - l.includedQty), description: [l.description, `Zusatzmaterial (${l.includedQty.toLocaleString("de-DE")} in der Anlage enthalten)`].filter(Boolean).join(" · ") } : l))
      .filter((l) => !priced(l) || (l.quantity > 0 && (l.unitPrice > 0 || l.kind !== "ARTICLE")));
    const funding = await loadFunding();
    if (funding.show === "HINWEIS") lines = mergeFunding(lines);
    // leere Überschriften entfernen
    lines = lines.filter((l, i) => l.kind !== "HEADING" || (lines[i + 1] && lines[i + 1].kind !== "HEADING" && lines[i + 1].kind !== "SUBTOTAL"));
  }
  if (type === "ZUMIETANFRAGE") {
    // markierte Zumiete-Positionen plus Fehlmengen aus dem Bestand
    const short = (await stockOverview()).shortages.get(bookingId) ?? [];
    const rent = lines.filter((l) => physical(l) && l.rentIn);
    for (const s of short) {
      if (s.person) continue; // doppelt gebuchte Person, nichts zum Zumieten
      const base = lines.find((l) => l.kind === "ARTICLE" && l.number === s.number && !l.rentIn && !l.inUnit && !l.broughtBy);
      if (base) rent.push({ ...base, quantity: s.need - s.have, rentIn: true, description: `Fehlmenge aus eigenem Bestand${s.site ? ` (Lagerort ${s.site})` : ""}` });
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
      owner: b.owner?.name ?? null,
      updatedAt: b.updatedAt.toISOString(),
      address: org ? [org.name, org.contactName, org.street, [org.zip, org.city].filter(Boolean).join(" "), org.country].filter((x): x is string => !!x) : [b.organizer, b.contactName],
    },
    lines,
    supplier: supplier ? { name: supplier.name, contactName: supplier.contactName, email: supplier.email, phone: supplier.phone, address: [supplier.street, [supplier.zip, supplier.city].filter(Boolean).join(" "), supplier.country].filter((x): x is string => !!x) } : null,
  };
}
