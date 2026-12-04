"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { gate } from "@/lib/gate";
import { requireBackoffice } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { snapshot } from "@/lib/documents";
import { lineSum } from "@/lib/labels";
import { COST_CATS, INVOICE_TYPES, gross, paidSum } from "@/lib/pricing";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => { const v = parseFloat(str(f, k).replace(",", ".")); return Number.isFinite(v) ? v : null; };
const jobPage = (id: string) => revalidatePath(`/backoffice/anfragen/${id}`);
async function log(bookingId: string, text: string) {
  const u = await requireBackoffice();
  await prisma.bookingEvent.create({ data: { bookingId, text, actor: u.name } });
}

// ---------- Kalkulation ----------
export async function saveJobCost(f: FormData) {
  await gate("angebote", "finance.saveJobCost", "Nebenkosten speichern", f);
  const bookingId = str(f, "bookingId");
  const amount = num(f, "amount");
  const category = COST_CATS[str(f, "category")] ? str(f, "category") : "SONSTIGES";
  if (amount == null) return;
  const id = str(f, "id");
  const data = { category, name: str(f, "name") || COST_CATS[category], amount };
  if (id) await prisma.jobCost.update({ where: { id }, data });
  else await prisma.jobCost.create({ data: { ...data, bookingId } });
  jobPage(bookingId);
}
export async function deleteJobCost(f: FormData) {
  await gate("angebote", "finance.deleteJobCost", "Nebenkosten löschen", f);
  await prisma.jobCost.delete({ where: { id: str(f, "id") } });
  jobPage(str(f, "bookingId"));
}
export async function saveStaffFee(f: FormData) {
  await gate("angebote", "finance.saveStaffFee", "Honorar speichern", f);
  await prisma.staffRequest.update({ where: { id: str(f, "id") }, data: { fee: num(f, "fee"), travelCost: num(f, "travelCost") } });
  jobPage(str(f, "bookingId"));
}
export async function saveCostPrice(f: FormData) {
  await gate("angebote", "finance.saveCostPrice", "Einkaufspreis speichern", f);
  const status = str(f, "rentStatus");
  await prisma.jobPosition.updateMany({
    where: { id: str(f, "id"), bookingId: str(f, "bookingId") },
    data: { costPrice: num(f, "costPrice") ?? 0, ...(f.has("supplierId") ? { supplierId: str(f, "supplierId") || null } : {}), ...(["OFFEN", "ANGEFRAGT", "BESTAETIGT", "ABGESAGT"].includes(status) ? { rentStatus: status } : {}) },
  });
  jobPage(str(f, "bookingId"));
}

// ---------- Rechnungen ----------
/** Rechnung aus dem aktuellen Stand: normale Rechnung, Anzahlung (x %), Schlussrechnung (abzüglich Anzahlungen) oder Gutschrift. */
export async function createInvoice(f: FormData) {
  await gate("angebote", "finance.createInvoice", "Rechnung erstellen", f);
  const user = await requireBackoffice();
  const bookingId = str(f, "bookingId");
  const type = INVOICE_TYPES[str(f, "type")] ? str(f, "type") : "RECHNUNG";
  const s = await getSettings();
  const vatRate = parseFloat(s.mwst.replace(",", ".")) || 19;
  const due = new Date(Date.now() + (parseInt(s.rechnung_zahlungsziel, 10) || 14) * 864e5);
  const data = await snapshot(bookingId, "RECHNUNG", null);
  const priced = data.lines.filter((l) => !["HEADING", "SUBTOTAL", "NOTE"].includes(l.kind));
  const total = Math.round(priced.reduce((n, l) => n + lineSum(l), 0) * 100) / 100;
  let net = total;
  let percent: number | null = null;
  let refId: string | null = null;
  const extra: Record<string, unknown> = {};
  if (type === "ANZAHLUNG") {
    percent = Math.min(100, Math.max(1, num(f, "percent") ?? 30));
    net = Math.round(total * percent) / 100;
    extra.basis = total;
  }
  if (type === "SCHLUSS") {
    const prev = await prisma.invoice.findMany({ where: { bookingId, type: "ANZAHLUNG", status: { not: "STORNIERT" } }, orderBy: { number: "asc" } });
    extra.deductions = prev.map((p) => ({ number: p.number, date: p.date.toISOString(), net: p.net }));
    net = Math.round((total - prev.reduce((n, p) => n + p.net, 0)) * 100) / 100;
  }
  if (type === "GUTSCHRIFT") {
    const ref = await prisma.invoice.findFirst({ where: { id: str(f, "refId"), bookingId } });
    if (!ref) return;
    refId = ref.id;
    const amount = num(f, "amount");
    net = -Math.abs(amount != null && amount > 0 ? amount : ref.net);
    extra.ref = { number: ref.number, net: ref.net };
  }
  const inv = await prisma.invoice.create({
    data: {
      bookingId, type, title: `${INVOICE_TYPES[type]} ${data.job.eventName}`, dueDate: due, net, vatRate, percent, refId,
      data: { ...data, ...extra } as unknown as Prisma.InputJsonValue, note: str(f, "note") || null, createdBy: user.name,
    },
  });
  await log(bookingId, `${INVOICE_TYPES[type]} R-${inv.number} erstellt (${net.toLocaleString("de-DE", { style: "currency", currency: "EUR" })} netto)`);
  redirect(`/backoffice/rechnungen/${inv.id}`);
}

export async function addPayment(f: FormData) {
  await gate("angebote", "finance.addPayment", "Zahlung buchen", f);
  const id = str(f, "invoiceId");
  const amount = num(f, "amount");
  if (!amount) return;
  const dateStr = str(f, "date");
  await prisma.payment.create({ data: { invoiceId: id, amount, date: dateStr ? new Date(dateStr) : new Date(), note: str(f, "note") || null } });
  const inv = await prisma.invoice.findUniqueOrThrow({ where: { id }, include: { payments: true } });
  const done = Math.abs(gross(inv) - paidSum(inv)) < 0.01 || (inv.net >= 0 ? paidSum(inv) >= gross(inv) : paidSum(inv) <= gross(inv));
  if (done && inv.status === "OFFEN") await prisma.invoice.update({ where: { id }, data: { status: "BEZAHLT" } });
  await log(inv.bookingId, `Zahlung ${amount.toLocaleString("de-DE", { style: "currency", currency: "EUR" })} zu R-${inv.number} gebucht`);
  revalidatePath(`/backoffice/rechnungen/${id}`);
  revalidatePath("/backoffice/rechnungen");
}
export async function deletePayment(f: FormData) {
  await gate("angebote", "finance.deletePayment", "Zahlung löschen", f);
  const p = await prisma.payment.delete({ where: { id: str(f, "id") } });
  await prisma.invoice.updateMany({ where: { id: p.invoiceId, status: "BEZAHLT" }, data: { status: "OFFEN" } });
  revalidatePath(`/backoffice/rechnungen/${p.invoiceId}`);
}
export async function setInvoiceStatus(f: FormData) {
  await gate("angebote", "finance.setInvoiceStatus", "Rechnungsstatus ändern", f);
  const status = str(f, "status");
  if (!["OFFEN", "BEZAHLT", "STORNIERT"].includes(status)) return;
  const inv = await prisma.invoice.update({ where: { id: str(f, "invoiceId") }, data: { status } });
  await log(inv.bookingId, `R-${inv.number}: ${status.toLowerCase()}`);
  revalidatePath(`/backoffice/rechnungen/${inv.id}`);
  revalidatePath("/backoffice/rechnungen");
}
