import "server-only";
import { prisma } from "./db";
import { posTotal } from "./positions";
import { gross, paidSum } from "./pricing";
import { netOf, planKey } from "./purchases";
import { CHECKED } from "./purchasesDb";

/** Kalkulation eines Jobs: Erlös aus den Positionen gegen Zumiete, Honorare, Nebenkosten und zugeordnete Eingangsrechnungen. */
export async function jobCalc(bookingId: string) {
  const [positions, staff, costs, invoices, purchases] = await Promise.all([
    prisma.jobPosition.findMany({ where: { bookingId }, orderBy: { sortOrder: "asc" }, include: { supplier: { select: { id: true, name: true } } } }),
    prisma.staffRequest.findMany({ where: { bookingId, status: { in: ["OFFEN", "ZUGESAGT"] } }, include: { user: { select: { name: true } }, days: true } }),
    prisma.jobCost.findMany({ where: { bookingId }, orderBy: { createdAt: "asc" } }),
    prisma.invoice.findMany({ where: { bookingId }, include: { payments: true }, orderBy: { number: "asc" } }),
    prisma.purchaseLine.findMany({ where: { bookingId, invoice: CHECKED }, include: { invoice: { select: { id: true, number: true, supplierName: true, date: true } } }, orderBy: [{ invoice: { date: "asc" } }, { sortOrder: "asc" }] }),
  ]);
  // Liegt zu geplanten Kosten die echte Rechnung vor, zählt nur noch die Rechnung
  const covered = new Set(purchases.flatMap((l) => l.covers));
  const billed = netOf(purchases);
  // Der Zuschuss senkt den Kundenpreis und kommt als eigene Einnahme vom Verband wieder dazu
  const customer = positions.reduce((n, p) => n + posTotal(p), 0);
  const funding = -positions.filter((p) => p.kind === "FUNDING").reduce((n, p) => n + posTotal(p), 0);
  const revenue = customer + funding;
  const rentIn = positions.filter((p) => p.rentIn || p.costPrice > 0);
  const rentCost = rentIn.filter((p) => !covered.has(planKey.position(p.id))).reduce((n, p) => n + p.costPrice * p.quantity * p.days, 0);
  const staffCost = staff.filter((s) => !covered.has(planKey.staff(s.id))).reduce((n, s) => n + (s.fee ?? 0) + (s.travelCost ?? 0), 0);
  const extra = costs.filter((c) => !covered.has(planKey.cost(c.id))).reduce((n, c) => n + c.amount, 0);
  const cost = rentCost + staffCost + extra + billed;
  const live = invoices.filter((i) => i.status !== "STORNIERT");
  const invoiced = live.reduce((n, i) => n + i.net, 0);
  const open = live.filter((i) => i.status === "OFFEN").reduce((n, i) => n + gross(i) - paidSum(i), 0);
  return { positions, rentIn, staff, costs, invoices, purchases, covered, billed, customer, funding, revenue, rentCost, staffCost, extra, cost, margin: revenue - cost, marginPct: revenue ? ((revenue - cost) / revenue) * 100 : 0, invoiced, open };
}
