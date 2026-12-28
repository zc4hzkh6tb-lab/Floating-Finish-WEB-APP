import Link from "next/link";
import { notFound } from "next/navigation";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { eur } from "@/lib/labels";
import { INVOICE_STATUS, INVOICE_TYPES, gross, paidSum } from "@/lib/pricing";
import { addPayment, deletePayment, setInvoiceStatus } from "../../finance-actions";
import { mailTo } from "@/lib/project";
import { DocSheet } from "@/components/docs/DocSheet";
import { InvoiceTable, type InvoiceData } from "@/components/docs/content";
import { loadDocLook } from "@/lib/docDesignDb";
import { DocControls, projectShown } from "../../DocControls";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rechnung" };

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kopf?: string }> }) {
  const { level } = await requireArea("angebote");
  const { id } = await params;
  const [inv, look] = await Promise.all([prisma.invoice.findUnique({ where: { id }, include: { payments: { orderBy: { date: "asc" } }, booking: true } }), loadDocLook()]);
  if (!inv) notFound();
  const d = inv.data as unknown as InvoiceData;
  const paid = paidSum(inv);
  const credit = inv.type === "GUTSCHRIFT";
  const { to, greeting } = await mailTo(inv.bookingId, true);
  const kind = credit ? "Gutschrift" : "Rechnung";
  const mail = { bookingId: inv.bookingId, to, subject: `${kind} R-${inv.number}: ${d.job.eventName}`, filename: `${kind} R-${inv.number}.pdf`, body: `${greeting}\n\nanbei erhalten Sie unsere ${INVOICE_TYPES[inv.type]} R-${inv.number} für ${d.job.eventName}.${credit ? "" : ` Bitte überweisen Sie den Betrag bis zum ${inv.dueDate.toLocaleDateString("de-DE")}.`}\n\nVielen Dank für die Zusammenarbeit!` };
  const doc = credit ? "gutschrift" : inv.type === "ANZAHLUNG" ? "anzahlung" : "rechnung";
  const shown = projectShown(look, doc, (await searchParams).kopf);
  const [date, due] = [inv.date.toLocaleDateString("de-DE"), inv.dueDate.toLocaleDateString("de-DE")];
  return (
    <>
      <DocSheet
        doc={doc}
        look={look}
        title={INVOICE_TYPES[inv.type]}
        mark={inv.status === "STORNIERT" ? "(storniert)" : undefined}
        meta={[`${kind} R-${inv.number} · Projekt #${d.job.number}`, `Datum ${date}`, credit ? "" : `zahlbar bis ${due}`, d.job.vatId ? `Ihre USt-IdNr. ${d.job.vatId}` : ""]}
        vars={{ nummer: `R-${inv.number}`, datum: date, faellig: due, prozent: (inv.percent ?? 0).toLocaleString("de-DE", { maximumFractionDigits: 2 }), rechnung: d.ref ? `R-${d.ref.number}` : "", summe: eur(gross(inv)), notiz: inv.note }}
        recipient={d.job.address}
        project={{ number: d.job.number, eventName: d.job.eventName, organizer: d.job.organizer, location: d.job.location, days: d.job.days, contact: [d.job.contactName, d.job.contactPhone, d.job.contactEmail].filter(Boolean).join(" · "), owner: d.job.owner ?? null, updatedAt: d.job.updatedAt ?? null }}
        showProject={shown}
        controls={<DocControls back={`/backoffice/anfragen/${inv.bookingId}?tab=kalkulation`} backLabel={`Projekt #${inv.booking.number}`} href={`/backoffice/rechnungen/${inv.id}`} shown={shown} mail={mail} />}
      >
        <InvoiceTable inv={inv} d={d} />
      </DocSheet>

      {/* Zahlungen und Status – nur am Bildschirm */}
      <div className="mx-auto max-w-3xl space-y-3 p-6 text-sm print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">Status: {INVOICE_STATUS[inv.status]}</span>
          <span className="text-neutral-400">· bezahlt {eur(paid)} · offen {eur(inv.status === "OFFEN" ? gross(inv) - paid : 0)}</span>
          <Link href="/backoffice/rechnungen" className="ml-auto text-amber-400">Alle Rechnungen</Link>
        </div>
        {inv.payments.map((p) => (
          <div key={p.id} className="flex items-center justify-between rounded-lg border border-neutral-800 px-3 py-2">
            <span>{p.date.toLocaleDateString("de-DE")} · {eur(p.amount)}{p.note ? ` · ${p.note}` : ""}</span>
            {level === "EDIT" && <form action={deletePayment}><input type="hidden" name="id" value={p.id} /><button className="text-red-400">×</button></form>}
          </div>
        ))}
        {level === "EDIT" && (
          <div className="flex flex-wrap gap-2">
            {inv.status === "OFFEN" && (
              <form action={addPayment} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="invoiceId" value={inv.id} />
                <input name="amount" defaultValue={(gross(inv) - paid).toFixed(2)} className="input !w-28" />
                <input name="date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} className="input !w-40" />
                <input name="note" placeholder="Notiz" className="input !w-40" />
                <button className="btn-primary">Zahlung buchen</button>
              </form>
            )}
            {inv.status !== "STORNIERT" && <form action={setInvoiceStatus}><input type="hidden" name="invoiceId" value={inv.id} /><input type="hidden" name="status" value="STORNIERT" /><button className="btn-ghost text-red-400">Stornieren</button></form>}
            {inv.status === "STORNIERT" && <form action={setInvoiceStatus}><input type="hidden" name="invoiceId" value={inv.id} /><input type="hidden" name="status" value="OFFEN" /><button className="btn-ghost">Wieder öffnen</button></form>}
          </div>
        )}
      </div>
    </>
  );
}
