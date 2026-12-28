import "server-only";
import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { compact, readInvoice, type Parsed } from "./einvoice";
import { guessCat, isCat, netOf, plannedCosts, vatOf, type Planned, type PurchaseCat } from "./purchases";
import { getSettings } from "./settings";

/** Zählt in Jobs und Auswertung: alles, was ein Mensch geprüft hat. */
export const CHECKED = { status: { not: "PRUEFEN" } } satisfies Prisma.PurchaseInvoiceWhereInput;

/** Art der Datei am Inhalt erkennen, nicht am Namen. */
export function purchaseMime(d: Buffer) {
  if (d.subarray(0, 1024).includes("%PDF-")) return "application/pdf";
  if (d.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return "image/png";
  if (d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff) return "image/jpeg";
  if (d.toString("latin1", 0, 4) === "RIFF" && d.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  if (/^[^\w<]{0,8}</.test(d.toString("latin1", 0, 40).replace(/\0/g, ""))) return "text/xml";
  return null;
}

type Match = { id: string; name: string; vatId: string | null; iban: string | null };
/** Lieferant aus den Kontakten: erst USt-IdNr., dann IBAN, dann gleicher Name. */
export const matchSupplier = <T extends Match>(d: { vatId?: string; iban?: string; supplierName?: string }, list: T[]) =>
  list.find((s) => d.vatId && compact(s.vatId) === compact(d.vatId)) ??
  list.find((s) => d.iban && compact(s.iban) === compact(d.iban)) ??
  list.find((s) => d.supplierName && compact(s.name) === compact(d.supplierName));

/** Kostenart, die bei diesem Lieferanten zuletzt gewählt wurde. */
async function lastCat(supplierId: string): Promise<PurchaseCat | null> {
  const l = await prisma.purchaseLine.findFirst({ where: { invoice: { supplierId, ...CHECKED } }, orderBy: [{ invoice: { createdAt: "desc" } }, { sortOrder: "asc" }], select: { category: true } });
  return l && isCat(l.category) ? l.category : null;
}

/** Datei auslesen und als „zu prüfen“ ablegen. Dieselbe Datei wird nicht zweimal angelegt. */
export async function importFile(data: Buffer, mime: string, name: string, by: string): Promise<{ id: string; known: boolean }> {
  const sha256 = createHash("sha256").update(data).digest("hex");
  const same = () => prisma.purchaseFile.findUnique({ where: { sha256 }, select: { invoiceId: true } });
  const old = await same();
  if (old) return { id: old.invoiceId, known: true };
  const [suppliers, s] = await Promise.all([prisma.supplier.findMany({ select: { id: true, name: true, vatId: true, iban: true } }), getSettings()]);
  const { source, data: d } = await readInvoice(data, mime, { suppliers, own: { name: s.firma_name, text: `${s.firma_name} ${s.firma_adresse} ${s.firma_kontakt} ${s.firma_bank}` } });
  const supplier = matchSupplier(d, suppliers);
  const cat = supplier && (await lastCat(supplier.id));
  if (supplier && d.supplierName && compact(supplier.name) !== compact(d.supplierName)) d.hints.push(`Auf der Rechnung steht „${d.supplierName}“. Über USt-IdNr. oder IBAN passt sie zum Lieferanten „${supplier.name}“.`);
  const lines = d.lines.map((l, i) => ({ ...l, name: l.name.slice(0, 500), sortOrder: i, category: cat ?? guessCat(`${/laut Rechnung$/.test(l.name) ? d.lines[0].name : l.name} ${d.supplierName ?? ""}`) }));
  const { lines: _, ...parsed } = d;
  void _;
  try {
    const inv = await prisma.purchaseInvoice.create({
      data: {
        supplierId: supplier?.id, supplierName: supplier?.name ?? d.supplierName ?? "", invoiceNo: d.invoiceNo?.slice(0, 100),
        date: new Date(d.date ?? new Date().toISOString().slice(0, 10)), dueDate: d.dueDate ? new Date(d.dueDate) : null,
        net: netOf(lines), vat: d.vat ?? vatOf(lines), source, parsed: parsed as unknown as Prisma.InputJsonValue, createdBy: by,
        lines: { create: lines }, file: { create: { name: name.slice(0, 200), mime, size: data.length, sha256, data: new Uint8Array(data) } },
      },
    });
    return { id: inv.id, known: false };
  } catch (e) {
    // zeitgleich zweimal hochgeladen
    const twin = e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" ? await same() : null;
    if (twin) return { id: twin.invoiceId, known: true };
    throw e;
  }
}

/** Hinweise zur Prüfung: aus dem Auslesen, mögliche doppelte Rechnung, geänderte Bankverbindung. */
export async function checkHints(inv: { id: string; status: string; supplierId: string | null; supplierName: string; invoiceNo: string | null; parsed: Prisma.JsonValue }) {
  const p = (inv.parsed ?? {}) as Partial<Parsed>;
  const [twins, supplier] = await Promise.all([
    inv.invoiceNo ? prisma.purchaseInvoice.findMany({ where: { id: { not: inv.id }, invoiceNo: { equals: inv.invoiceNo, mode: "insensitive" } }, select: { id: true, number: true, supplierId: true, supplierName: true } }) : [],
    inv.supplierId ? prisma.supplier.findUnique({ where: { id: inv.supplierId }, select: { iban: true } }) : null,
  ]);
  const twin = twins.find((t) => (t.supplierId && t.supplierId === inv.supplierId) || compact(t.supplierName) === compact(inv.supplierName));
  return {
    hints: inv.status === "PRUEFEN" ? p.hints ?? [] : [],
    twin,
    iban: supplier?.iban && p.iban && compact(supplier.iban) !== compact(p.iban) ? { known: supplier.iban, now: p.iban } : null,
  };
}

/** Geplante Kosten eines Jobs für die Zuordnung, mit Vermerk, welche schon eine andere Rechnung ersetzt. */
export async function jobPlannedCosts(bookingId: string, exceptInvoice: string): Promise<(Planned & { taken: number | null })[]> {
  const [positions, staff, costs, lines] = await Promise.all([
    prisma.jobPosition.findMany({ where: { bookingId, costPrice: { gt: 0 } }, orderBy: { sortOrder: "asc" }, include: { supplier: { select: { name: true } } } }),
    prisma.staffRequest.findMany({ where: { bookingId, status: { in: ["OFFEN", "ZUGESAGT"] } }, include: { user: { select: { name: true } } } }),
    prisma.jobCost.findMany({ where: { bookingId }, orderBy: { createdAt: "asc" } }),
    prisma.purchaseLine.findMany({ where: { bookingId, invoiceId: { not: exceptInvoice } }, select: { covers: true, invoice: { select: { number: true } } } }),
  ]);
  return plannedCosts({ positions, staff, costs }).map((p) => ({ ...p, taken: lines.find((l) => l.covers.includes(p.key))?.invoice.number ?? null }));
}
