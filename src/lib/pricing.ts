// Preisstaffel und Kalkulation (Server und Client)

/**
 * Mietfaktor aus der Staffel, z. B. "100,50,50,40": Tag 1 = 100 %, Tag 2 = 50 %, Tag 3 = 50 %, ab Tag 4 je 40 %.
 * 2 Tage → 1,5; 4 Tage → 2,4.
 */
export function rentFactor(days: number, scale: string) {
  const steps = scale.split(/[,; ]+/).map((x) => parseFloat(x.replace(",", "."))).filter((x) => Number.isFinite(x) && x >= 0);
  if (!steps.length) return days;
  let f = 0;
  for (let d = 0; d < days; d++) f += (steps[Math.min(d, steps.length - 1)] ?? 100) / 100;
  return Math.round(f * 100) / 100;
}

export const COST_CATS: Record<string, string> = { FAHRT: "Fahrt / Transport", HOTEL: "Hotel", VERPFLEGUNG: "Verpflegung", ZUMIETE: "Zumiete (pauschal)", FREMDLEISTUNG: "Fremdleistung", SONSTIGES: "Sonstiges" };
export const INVOICE_TYPES: Record<string, string> = { RECHNUNG: "Rechnung", ANZAHLUNG: "Anzahlungsrechnung", SCHLUSS: "Schlussrechnung", GUTSCHRIFT: "Gutschrift" };
export const INVOICE_STATUS: Record<string, string> = { OFFEN: "offen", BEZAHLT: "bezahlt", STORNIERT: "storniert" };
export const gross = (i: { net: number; vatRate: number }) => Math.round(i.net * (1 + i.vatRate / 100) * 100) / 100;
export const paidSum = (i: { payments: { amount: number }[] }) => i.payments.reduce((n, p) => n + p.amount, 0);
export const RENT_STATUS: Record<string, string> = { OFFEN: "noch nicht angefragt", ANGEFRAGT: "angefragt", BESTAETIGT: "bestätigt", ABGESAGT: "abgesagt" };
