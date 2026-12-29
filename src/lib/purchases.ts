// Eingangsrechnungen: Kostenarten und Rechenregeln (Server und Client)

/**
 * job: Kosten, die direkt durch einen Job entstehen. Nur sie lassen sich einem Job zuordnen. Geräte, Wartung, Abos usw.
 * verteilt die Auswertung „Materialkosten“ rechnerisch auf die Jobs, sie würden dort sonst doppelt zählen.
 */
export const PURCHASE_CATS = {
  GERAET: { label: "Geräte & Anschaffungen", job: false },
  VERBRAUCH: { label: "Kabel, Verbrauch & Kleinteile", job: false },
  WARTUNG: { label: "Wartung & Reparatur", job: false },
  ABO: { label: "Abos & Software", job: false },
  VERSICHERUNG: { label: "Versicherungen", job: false },
  FAHRZEUG: { label: "Fahrzeuge (Unterhalt)", job: false },
  RAUM: { label: "Lager, Büro & Miete", job: false },
  WERBUNG: { label: "Werbung", job: false },
  PERSONAL: { label: "Löhne & Gehälter", job: false },
  ZUMIETE: { label: "Zumiete", job: true },
  FREMDLEISTUNG: { label: "Freelancer & Fremdleistung", job: true },
  FAHRT: { label: "Fahrt & Transport", job: true },
  HOTEL: { label: "Hotel", job: true },
  VERPFLEGUNG: { label: "Verpflegung", job: true },
  SONSTIGES: { label: "Sonstiges", job: true },
} as const;
export type PurchaseCat = keyof typeof PURCHASE_CATS;
export const isCat = (s: string): s is PurchaseCat => s in PURCHASE_CATS;
export const catLabel = (s: string) => (isCat(s) ? PURCHASE_CATS[s].label : s);

export const PURCHASE_STATUS: Record<string, string> = { PRUEFEN: "zu prüfen", OFFEN: "offen", BEZAHLT: "bezahlt" };
export const PURCHASE_SOURCE: Record<string, string> = { HAND: "von Hand", XRECHNUNG: "E-Rechnung (XRechnung)", ZUGFERD: "E-Rechnung (ZUGFeRD)", TEXT: "aus dem PDF-Text gelesen" };
export const MAX_PURCHASE_FILE = 15 * 1024 * 1024; // je Beleg, passt durch nginx (20 MB)

const r2 = (n: number) => Math.round((n + Number.EPSILON * Math.sign(n)) * 100) / 100;

/** Zahl aus einer deutschen Eingabe: „1.234,50“, „1234,5“, „1234.50“. */
export function parseAmount(s: string): number | null {
  const t = s.replace(/[€\s]/g, "");
  const v = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : /^-?\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "") : t);
  return t && Number.isFinite(v) ? v : null;
}

/** Steuer aus den Zeilen, je Steuersatz gerundet wie auf der Rechnung. */
export function vatOf(lines: { net: number; vatRate: number }[]) {
  const by = new Map<number, number>();
  for (const l of lines) by.set(l.vatRate, (by.get(l.vatRate) ?? 0) + l.net);
  return r2([...by].reduce((n, [rate, net]) => n + r2((net * rate) / 100), 0));
}
export const netOf = (lines: { net: number }[]) => r2(lines.reduce((n, l) => n + l.net, 0));

/** Feste Stichwörter für den Vorschlag der Kostenart. Die letzte Kostenart des Lieferanten geht vor. */
const WORDS: [RegExp, PurchaseCat][] = [
  [/hotel|pension|übernachtung|ferienwohnung|gasthof/i, "HOTEL"],
  [/tankstelle|diesel|super e\d|benzin|maut|fähre|bahnticket|mietwagen|sprinter|parkhaus/i, "FAHRT"],
  [/catering|restaurant|verpflegung|bäckerei|imbiss/i, "VERPFLEGUNG"],
  [/versicherung/i, "VERSICHERUNG"],
  [/\babo\b|abonnement|lizenz|subscription|software|hosting|starlink|mobilfunk|monatlich/i, "ABO"],
  [/reparatur|wartung|instandsetzung|prüfung/i, "WARTUNG"],
  [/miete (?:kamera|led|technik)|zumiete|verleih|dry.?hire/i, "ZUMIETE"],
  [/kabel|batterie|akku|gaffa|klebeband|stecker|adapter/i, "VERBRAUCH"],
  [/kamera|camcorder|objektiv|stativ|mischer|monitor|laptop|drohne|mikrofon|funkstrecke/i, "GERAET"],
];
export const guessCat = (text: string): PurchaseCat => WORDS.find(([re]) => re.test(text))?.[1] ?? "SONSTIGES";

/** Geplante Kosten eines Jobs, einzeln ansprechbar. Eine Rechnungszeile kann sie ersetzen (PurchaseLine.covers). */
export type Planned = { key: string; label: string; amount: number; category: PurchaseCat; who?: string | null };
type PlanSource = {
  positions: { id: string; name: string; quantity: number; days: number; costPrice: number; rentIn: boolean; supplier?: { name: string } | null }[];
  staff: { id: string; task: string; fee: number | null; travelCost: number | null; user: { name: string } }[];
  costs: { id: string; category: string; name: string; amount: number }[];
};
export const planKey = { position: (id: string) => `zumiete:${id}`, staff: (id: string) => `honorar:${id}`, cost: (id: string) => `kosten:${id}` };
export function plannedCosts({ positions, staff, costs }: PlanSource): Planned[] {
  return [
    ...positions.filter((p) => p.costPrice > 0).map((p) => ({ key: planKey.position(p.id), label: p.name, amount: r2(p.costPrice * p.quantity * p.days), category: p.rentIn ? "ZUMIETE" as const : "FREMDLEISTUNG" as const, who: p.supplier?.name })),
    ...staff.filter((s) => (s.fee ?? 0) + (s.travelCost ?? 0) > 0).map((s) => ({ key: planKey.staff(s.id), label: `${s.user.name}, ${s.task}`, amount: r2((s.fee ?? 0) + (s.travelCost ?? 0)), category: "FREMDLEISTUNG" as const, who: s.user.name })),
    ...costs.map((c) => ({ key: planKey.cost(c.id), label: c.name, amount: c.amount, category: isCat(c.category) ? c.category : "SONSTIGES" as const })),
  ];
}

/** Eine Zeile im Formular, so wie sie gespeichert wird. */
export type LineInput = { id?: string; stocked?: boolean; name: string; quantity: number; net: number; vatRate: number; category: PurchaseCat; bookingId: string | null; articleId: string | null; covers: string[] };
