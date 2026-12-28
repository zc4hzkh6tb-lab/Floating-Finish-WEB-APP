"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireBackoffice } from "@/lib/auth";
import type { Parsed } from "@/lib/einvoice";
import { gate, inApproval, requireArea } from "@/lib/gate";
import { PURCHASE_CATS, isCat, netOf, parseAmount, vatOf, type LineInput } from "@/lib/purchases";
import { jobPlannedCosts, matchSupplier } from "@/lib/purchasesDb";

const PATH = "/backoffice/eingangsrechnungen";
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const day = (s: string) => { const d = new Date(s); return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(+d) ? d : null; };

/** Zeilen aus dem Formular prüfen. Verweise auf Jobs, Artikel und geplante Kosten bleiben nur, wenn es sie gibt. */
async function readLines(json: string, invoiceId: string): Promise<LineInput[]> {
  let raw: unknown;
  try { raw = JSON.parse(json); } catch { return []; }
  const rows = (Array.isArray(raw) ? raw : []).slice(0, 300).flatMap((x: Partial<Record<keyof LineInput, unknown>>): LineInput[] => {
    const net = Number(x?.net);
    if (!Number.isFinite(net) || (!net && !x.name)) return [];
    const category = typeof x.category === "string" && isCat(x.category) ? x.category : "SONSTIGES";
    const id = (v: unknown) => (typeof v === "string" && v ? v : null);
    return [{
      name: String(x.name ?? "").trim().slice(0, 500) || PURCHASE_CATS[category].label, quantity: Number(x.quantity) || 1, net: Math.round(net * 100) / 100,
      vatRate: Math.min(100, Math.max(0, Number(x.vatRate) || 0)), category, articleId: id(x.articleId),
      bookingId: PURCHASE_CATS[category].job ? id(x.bookingId) : null,
      covers: Array.isArray(x.covers) ? x.covers.filter((c): c is string => typeof c === "string") : [],
    }];
  });
  const ids = (k: "bookingId" | "articleId") => [...new Set(rows.flatMap((r) => r[k] ?? []))];
  const [jobs, articles] = await Promise.all([
    prisma.bookingRequest.findMany({ where: { id: { in: ids("bookingId") } }, select: { id: true } }),
    prisma.article.findMany({ where: { id: { in: ids("articleId") } }, select: { id: true } }),
  ]);
  const free = new Map(await Promise.all(jobs.map(async (j) => [j.id, new Set((await jobPlannedCosts(j.id, invoiceId)).filter((p) => p.taken === null).map((p) => p.key))] as const)));
  return rows.map((r) => ({
    ...r,
    bookingId: r.bookingId && free.has(r.bookingId) ? r.bookingId : null,
    articleId: articles.some((a) => a.id === r.articleId) ? r.articleId : null,
    covers: [...new Set(r.covers)].filter((c) => r.bookingId && free.get(r.bookingId)?.has(c)),
  }));
}

/** Speichern. step = „fertig“ gibt die Rechnung zusätzlich frei, erst dann zählt sie. */
export async function savePurchase(f: FormData) {
  await gate("einkauf", "purchase.savePurchase", "Eingangsrechnung speichern", f);
  const user = await requireBackoffice();
  // Das Feld heißt nicht „id“, weil das Formular mehrere Absende-Knöpfe hat (siehe README, Kostenrechner)
  const id = str(f, "invoiceId");
  const old = id ? await prisma.purchaseInvoice.findUnique({ where: { id } }) : null;
  if (id && !old) {
    if (inApproval()) throw new Error("Die Rechnung gibt es nicht mehr");
    redirect(PATH);
  }
  const lines = await readLines(str(f, "lines"), id);
  const p = (old?.parsed ?? {}) as Partial<Parsed>;
  const supplierName = str(f, "supplierName").slice(0, 200);
  const suppliers = await prisma.supplier.findMany({ select: { id: true, name: true, vatId: true, iban: true } });
  // Im Formular steht der Name. Passt er zu einem Kontakt, gilt dieser.
  let supplier = matchSupplier({ supplierName }, suppliers);
  const done = str(f, "step") === "fertig" && !!supplierName && lines.length > 0 && !!day(str(f, "date"));
  if (done && !supplier && f.get("createSupplier") === "on")
    supplier = await prisma.supplier.create({ data: { name: supplierName, street: p.street, zip: p.zip, city: p.city, country: p.country, email: p.email, phone: p.phone, vatId: p.vatId, iban: p.iban } });
  else if (done && supplier && ((!supplier.vatId && p.vatId) || (!supplier.iban && p.iban)))
    await prisma.supplier.update({ where: { id: supplier.id }, data: { vatId: supplier.vatId || p.vatId, iban: supplier.iban || p.iban } });
  const data = {
    supplierId: supplier?.id ?? null, supplierName: supplier?.name ?? supplierName, invoiceNo: str(f, "invoiceNo").slice(0, 100) || null,
    date: day(str(f, "date")) ?? old?.date ?? new Date(new Date().toISOString().slice(0, 10)), dueDate: day(str(f, "dueDate")),
    net: netOf(lines), vat: parseAmount(str(f, "vat")) ?? vatOf(lines), note: str(f, "note") || null,
    ...(done && (!old || old.status === "PRUEFEN") ? { status: "OFFEN" } : {}),
  };
  const create = lines.map((l, i) => ({ ...l, sortOrder: i }));
  const inv = old
    ? await prisma.purchaseInvoice.update({ where: { id }, data: { ...data, lines: { deleteMany: {}, create } } })
    : await prisma.purchaseInvoice.create({ data: { ...data, createdBy: user.name, lines: { create } } });
  revalidatePath("/backoffice", "layout");
  redirect(`${PATH}/${inv.id}?${str(f, "step") === "fertig" && !done ? "fehlt=1" : "ok=1"}`);
}

/** Bezahlt (mit Datum), wieder offen oder zurück auf „zu prüfen“. */
export async function setPurchaseStatus(f: FormData) {
  await gate("einkauf", "purchase.setPurchaseStatus", "Status einer Eingangsrechnung ändern", f);
  const status = str(f, "status");
  if (!["PRUEFEN", "OFFEN", "BEZAHLT"].includes(status)) return;
  // Ungeprüfte Rechnungen werden nur über das Formular freigegeben
  await prisma.purchaseInvoice.updateMany({ where: { id: str(f, "id"), status: { not: "PRUEFEN" } }, data: { status, paidAt: status === "BEZAHLT" ? day(str(f, "paidAt")) ?? new Date(new Date().toISOString().slice(0, 10)) : null } });
  revalidatePath("/backoffice", "layout");
}

/** Löschen geht nur, solange die Rechnung noch zu prüfen ist. Geprüfte müssen erst zurückgesetzt werden. */
export async function deletePurchase(f: FormData) {
  await gate("einkauf", "purchase.deletePurchase", "Eingangsrechnung löschen", f);
  await prisma.purchaseInvoice.deleteMany({ where: { id: str(f, "id"), status: "PRUEFEN" } });
  revalidatePath("/backoffice", "layout");
  redirect(PATH);
}

/** Für das Formular: geplante Kosten des gewählten Jobs. */
export async function plannedForJob(bookingId: string, invoiceId: string) {
  await requireArea("einkauf");
  return jobPlannedCosts(bookingId, invoiceId);
}
