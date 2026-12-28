import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { INVOICE_TYPES, gross, paidSum } from "@/lib/pricing";

/** CSV-Export der Rechnungen eines Jahres (Semikolon, deutsches Zahlenformat) – für Steuerbüro, DATEV- oder lexoffice-Import. */
export async function GET(req: Request) {
  await requireArea("angebote");
  const year = parseInt(new URL(req.url).searchParams.get("jahr") ?? "", 10) || new Date().getFullYear();
  const list = await prisma.invoice.findMany({
    where: { date: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } },
    orderBy: { number: "asc" },
    include: { payments: true, booking: { include: { organizerRef: true } } },
  });
  const n = (x: number) => x.toFixed(2).replace(".", ",");
  const q = (x: string | null | undefined) => `"${String(x ?? "").replace(/"/g, '""')}"`;
  const rows = [
    ["Rechnungsnr", "Art", "Datum", "Fällig", "Kunde", "Kundennr", "USt-IdNr", "Projekt", "Netto", "MwSt-Satz", "MwSt", "Brutto", "Bezahlt", "Offen", "Status"].join(";"),
    ...list.map((i) => [
      `R-${i.number}`, q(INVOICE_TYPES[i.type]), i.date.toISOString().slice(0, 10), i.dueDate.toISOString().slice(0, 10),
      q(i.booking.billingName || i.booking.organizerRef?.billingName || i.booking.organizer), q(i.booking.organizerRef?.customerNo), q(i.booking.vatId || i.booking.organizerRef?.vatId),
      q(`#${i.booking.number} ${i.booking.eventName}`), n(i.net), n(i.vatRate), n(gross(i) - i.net), n(gross(i)), n(paidSum(i)),
      n(i.status === "OFFEN" ? gross(i) - paidSum(i) : 0), i.status,
    ].join(";")),
  ];
  return new Response("﻿" + rows.join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="rechnungen-${year}.csv"` } });
}
