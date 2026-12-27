// Positionsarten im Job (geteilt von Server und Client)
export const POS_KINDS = {
  ARTICLE: { label: "Artikel", short: "Artikel", priced: true, rent: true },
  RENT_FLAT: { label: "Pauschale Mietposition", short: "Miete pauschal", priced: true, rent: true },
  SALE_FLAT: { label: "Pauschale Verkaufsposition", short: "Verkauf pauschal", priced: true, rent: false },
  RENT_FREE: { label: "Freie Mietposition", short: "Miete frei", priced: true, rent: true },
  SALE_FREE: { label: "Freie Verkaufsposition", short: "Verkauf frei", priced: true, rent: false },
  SERVICE: { label: "Freie Dienstleistung", short: "Dienstleistung", priced: true, rent: false },
  FUNDING: { label: "Zuschuss / Subvention", short: "Zuschuss", priced: true, rent: false },
  HEADING: { label: "Überschrift", short: "Überschrift", priced: false, rent: false },
  SUBTOTAL: { label: "Zwischensumme", short: "Zwischensumme", priced: false, rent: false },
  NOTE: { label: "Notiz / Freitext", short: "Notiz", priced: false, rent: false },
} as const;
export type PosKind = keyof typeof POS_KINDS;
export const BLOCKS: PosKind[] = ["HEADING", "SUBTOTAL", "RENT_FLAT", "SALE_FLAT", "RENT_FREE", "SALE_FREE", "SERVICE", "FUNDING", "NOTE"];

export type Pos = {
  id: string;
  kind: string;
  articleId: string | null;
  placeholderId?: string | null; // Geräteart, für die der Artikel eingesetzt wurde
  fromSiteId?: string | null; // von einem anderen Standort geholt
  number: string | null;
  name: string;
  description: string | null;
  quantity: number;
  unit: string;
  days: number;
  unitPrice: number;
  rentIn: boolean;
  sortOrder: number;
  parentId: string | null;
  bundleChild: boolean;
  staffRequestId?: string | null; // Material, das die zugesagte Person mitbringt
  includedQty: number;
  discount: number;
  hidden: boolean;
  costPrice: number;
};
/** Name auf Kundendokumenten: die Geräteart (z. B. „Kamera“) statt des Modells, außer der Name wurde im Job von Hand geändert. */
export const customerName = (p: { name: string; placeholder?: { name: string } | null; article?: { name: string; standsFor?: { name: string } | null } | null }) => {
  const kind = p.placeholder?.name ?? p.article?.standsFor?.name;
  return kind && p.name === p.article?.name ? kind : p.name;
};
/** Zuschüsse stehen immer mit Minus, egal wie sie eingetippt werden. */
export const signedPrice = (kind: string, price: number) => (kind === "FUNDING" ? -Math.abs(price) : price);
/** Berechnete Menge: was über die Anlage/das Paket hinausgeht. */
export const billableQty = (p: Pick<Pos, "quantity" | "includedQty">) => Math.max(0, p.quantity - (p.includedQty || 0));
/** Summe vor Rabatt (interne, nicht gedruckte Positionen zählen nicht). */
export const posGross = (p: Pos) => (POS_KINDS[p.kind as PosKind]?.priced && !p.hidden ? billableQty(p) * p.days * p.unitPrice : 0);
/** Summe nach Rabatt. */
export const posTotal = (p: Pos) => posGross(p) * (1 - Math.min(100, Math.max(0, p.discount || 0)) / 100);
