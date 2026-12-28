import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { PURCHASE_STATUS, catLabel } from "@/lib/purchases";
import { CHECKED } from "@/lib/purchasesDb";

/** CSV der geprüften Eingangsrechnungen eines Jahres, eine Zeile je Rechnungszeile (Semikolon, deutsches Zahlenformat). */
export async function GET(req: Request) {
  await requireArea("einkauf");
  const year = parseInt(new URL(req.url).searchParams.get("jahr") ?? "", 10) || new Date().getFullYear();
  const list = await prisma.purchaseInvoice.findMany({
    where: { ...CHECKED, date: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } },
    orderBy: [{ date: "asc" }, { number: "asc" }],
    include: { lines: { orderBy: { sortOrder: "asc" }, include: { booking: { select: { number: true, eventName: true } } } } },
  });
  const n = (x: number) => x.toFixed(2).replace(".", ",");
  // Texte stammen aus fremden Dateien: Formeln am Zellanfang entschärfen
  const q = (x: string | null | undefined) => `"${String(x ?? "").replace(/^(?=[=+\-@\t])/, "'").replace(/"/g, '""')}"`;
  const d = (x: Date | null) => x?.toISOString().slice(0, 10) ?? "";
  const rows = [
    ["Beleg", "Lieferant", "Rechnungsnr", "Datum", "Fällig", "Bezahlt am", "Status", "Bezeichnung", "Kostenart", "Projekt", "Netto", "MwSt-Satz"].join(";"),
    ...list.flatMap((i) => i.lines.map((l) => [`E-${i.number}`, q(i.supplierName), q(i.invoiceNo), d(i.date), d(i.dueDate), d(i.paidAt), PURCHASE_STATUS[i.status], q(l.name), q(catLabel(l.category)), q(l.booking && `#${l.booking.number} ${l.booking.eventName}`), n(l.net), n(l.vatRate)].join(";"))),
  ];
  return new Response("\ufeff" + rows.join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="eingangsrechnungen-${year}.csv"` } });
}
