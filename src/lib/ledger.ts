import "server-only";
import type { BookingStatus } from "@prisma/client";
import { prisma } from "./db";
import { posTotal } from "./positions";
import { catLabel, plannedCosts } from "./purchases";
import { CHECKED } from "./purchasesDb";

const WON: BookingStatus[] = ["BESTAETIGT", "IN_PLANUNG", "GEPLANT", "DURCHGEFUEHRT", "ABGERECHNET"];
export const INVEST = "GERAET";

/** Eine Einnahme oder Ausgabe, netto. planned: im Job geplant, die Rechnung dazu fehlt noch. */
export type Entry = { day: string; out: boolean; group: string; label: string; net: number; bookingId: string | null; supplier?: string; planned?: boolean };
export type LedgerJob = { id: string; number: number; eventName: string; day: string; invoiced: boolean; income: number; cost: number };

/**
 * Einnahmen und Ausgaben über alle Jahre. Regeln gegen Doppelzählung:
 * - Kunden: gestellte Rechnungen, am Rechnungsdatum. Zuschüsse der Verbände stehen auf der Kundenrechnung als Abzug und kommen hier als eigene Einnahme dazu.
 * - Ausgaben: geprüfte Eingangsrechnungen. Kaufpreise im Inventar und die Umlage „Materialkosten“ zählen nie mit.
 * - Geplante Jobkosten (Honorar, Zumiete, Nebenkosten) nur nach der Veranstaltung und nur, solange keine Rechnung sie ersetzt.
 */
export async function loadLedger() {
  const [invoices, lines, won] = await Promise.all([
    prisma.invoice.findMany({ where: { status: { not: "STORNIERT" } }, select: { net: true, date: true, bookingId: true } }),
    prisma.purchaseLine.findMany({ where: { invoice: CHECKED }, select: { net: true, category: true, bookingId: true, covers: true, invoice: { select: { date: true, supplierName: true } } } }),
    prisma.bookingRequest.findMany({
      where: { status: { in: WON } },
      select: {
        id: true, number: true, eventName: true, status: true, days: { select: { date: true } }, costs: true,
        positions: { where: { OR: [{ kind: "FUNDING" }, { costPrice: { gt: 0 } }] }, include: { supplier: { select: { name: true } } } },
        staff: { where: { status: "ZUGESAGT" }, select: { id: true, task: true, fee: true, travelCost: true, user: { select: { name: true } } } },
      },
    }),
  ]);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const today = iso(new Date());
  const entries: Entry[] = [
    ...invoices.map((i) => ({ day: iso(i.date), out: false, group: "KUNDEN", label: "Rechnungen an Kunden", net: i.net, bookingId: i.bookingId })),
    ...lines.map((l) => ({ day: iso(l.invoice.date), out: true, group: l.category, label: catLabel(l.category), net: l.net, bookingId: l.bookingId, supplier: l.invoice.supplierName })),
  ];
  const jobs: LedgerJob[] = [];
  for (const b of won) {
    const day = b.days.map((d) => iso(d.date)).sort().at(-1);
    if (!day || (day >= today && b.status !== "DURCHGEFUEHRT" && b.status !== "ABGERECHNET")) continue;
    const covered = new Set(lines.filter((l) => l.bookingId === b.id).flatMap((l) => l.covers));
    const funding = -b.positions.filter((p) => p.kind === "FUNDING").reduce((n, p) => n + posTotal(p), 0);
    if (funding) entries.push({ day, out: false, group: "VERBAND", label: "Zuschüsse der Verbände", net: funding, bookingId: b.id });
    for (const p of plannedCosts(b)) if (!covered.has(p.key)) entries.push({ day, out: true, group: p.category, label: catLabel(p.category), net: p.amount, bookingId: b.id, planned: true });
    const own = entries.filter((e) => e.bookingId === b.id);
    const sum = (out: boolean) => own.filter((e) => e.out === out).reduce((n, e) => n + e.net, 0);
    jobs.push({ id: b.id, number: b.number, eventName: b.eventName, day, invoiced: invoices.some((i) => i.bookingId === b.id), income: sum(false), cost: sum(true) });
  }
  return { entries, jobs };
}

export function totals(list: Entry[]) {
  const sum = (f: (e: Entry) => boolean) => list.reduce((n, e) => n + (f(e) ? e.net : 0), 0);
  const income = sum((e) => !e.out);
  const spent = sum((e) => e.out);
  const invest = sum((e) => e.out && e.group === INVEST);
  return { income, spent, invest, planned: sum((e) => !!e.planned), result: income - spent };
}
