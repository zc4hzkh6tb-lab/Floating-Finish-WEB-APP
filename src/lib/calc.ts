import "server-only";
import { prisma } from "./db";
import { posTotal } from "./positions";
import { gross, paidSum } from "./pricing";

/** Kalkulation eines Jobs: Erlös aus den Positionen gegen Zumiete, Honorare und Nebenkosten. */
export async function jobCalc(bookingId: string) {
  const [positions, staff, costs, invoices] = await Promise.all([
    prisma.jobPosition.findMany({ where: { bookingId }, orderBy: { sortOrder: "asc" }, include: { supplier: { select: { id: true, name: true } } } }),
    prisma.staffRequest.findMany({ where: { bookingId, status: { in: ["OFFEN", "ZUGESAGT"] } }, include: { user: { select: { name: true } }, days: true } }),
    prisma.jobCost.findMany({ where: { bookingId }, orderBy: { createdAt: "asc" } }),
    prisma.invoice.findMany({ where: { bookingId }, include: { payments: true }, orderBy: { number: "asc" } }),
  ]);
  // Der Zuschuss senkt den Kundenpreis und kommt als eigene Einnahme vom Verband wieder dazu
  const customer = positions.reduce((n, p) => n + posTotal(p), 0);
  const funding = -positions.filter((p) => p.kind === "FUNDING").reduce((n, p) => n + posTotal(p), 0);
  const revenue = customer + funding;
  const rentIn = positions.filter((p) => p.rentIn || p.costPrice > 0);
  const rentCost = rentIn.reduce((n, p) => n + p.costPrice * p.quantity * p.days, 0);
  const staffCost = staff.reduce((n, s) => n + (s.fee ?? 0) + (s.travelCost ?? 0), 0);
  const extra = costs.reduce((n, c) => n + c.amount, 0);
  const cost = rentCost + staffCost + extra;
  const live = invoices.filter((i) => i.status !== "STORNIERT");
  const invoiced = live.reduce((n, i) => n + i.net, 0);
  const open = live.filter((i) => i.status === "OFFEN").reduce((n, i) => n + gross(i) - paidSum(i), 0);
  return { positions, rentIn, staff, costs, invoices, customer, funding, revenue, rentCost, staffCost, extra, cost, margin: revenue - cost, marginPct: revenue ? ((revenue - cost) / revenue) * 100 : 0, invoiced, open };
}
