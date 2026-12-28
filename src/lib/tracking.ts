// Wie der Bestand eines Artikels geführt wird (geteilt von Server und Client).
// EINZEL: jedes Stück ist ein InventoryUnit mit Seriennummer, Kaufpreis und Kaufdatum.
// MENGE: nur eine Stückzahl, Zu- und Abgänge stehen in StockMovement.
export type Tracking = "EINZEL" | "MENGE";
export const TRACKING: Record<Tracking, string> = { EINZEL: "Einzeln", MENGE: "Menge" };
export const MOVEMENT: Record<string, string> = { ZUGANG: "Zugang", ABGANG: "Abgang", INVENTUR: "Gezählt" };
/** Vorgabe für neue Artikel: Geräte einzeln, Kabel, Zubehör und Verbrauchsmaterial als Menge. */
export const defaultTracking = (kind: string | null | undefined): Tracking => ((kind || "GERAET") === "GERAET" ? "EINZEL" : "MENGE");
export const MAX_UNITS = 200; // so viele Geräte lassen sich auf einmal anlegen

type Bought = { tracking: string; units: { status: string; purchasePrice: number | null }[]; movements: { type: string; quantity: number; unitPrice: number | null }[] };
/** Echte Kaufpreise (netto): Summe, Durchschnitt je Stück und für wie viele Stück ein Preis bekannt ist. */
export function purchases(a: Bought) {
  const rows = a.tracking === "EINZEL"
    ? a.units.filter((u) => u.status !== "AUSGEMUSTERT").map((u) => ({ n: 1, price: u.purchasePrice }))
    : a.movements.filter((m) => m.type === "ZUGANG").map((m) => ({ n: m.quantity, price: m.unitPrice }));
  const priced = rows.filter((r) => r.price != null);
  const count = priced.reduce((n, r) => n + r.n, 0);
  const sum = priced.reduce((n, r) => n + r.n * r.price!, 0);
  return { sum, count, average: count ? Math.round((sum / count) * 100) / 100 : null };
}
