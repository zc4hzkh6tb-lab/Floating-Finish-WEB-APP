import Link from "next/link";
import { notFound } from "next/navigation";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { eur, lineSum } from "@/lib/labels";
import { getSettings } from "@/lib/settings";
import type { DocData } from "@/lib/documents";
import { INVOICE_STATUS, INVOICE_TYPES, gross, paidSum } from "@/lib/pricing";
import { addPayment, deletePayment, setInvoiceStatus } from "../../finance-actions";
import { mailTo } from "@/lib/project";
import { DocHeader, DocShell } from "../../DocHeader";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rechnung" };

type Data = DocData & { basis?: number; deductions?: { number: number; date: string; net: number }[]; ref?: { number: number; net: number } };
const n = (x: number) => x.toLocaleString("de-DE", { maximumFractionDigits: 2 });

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kopf?: string }> }) {
  const { level } = await requireArea("angebote");
  const { id } = await params;
  const showProject = (await searchParams).kopf !== "0";
  const [inv, s] = await Promise.all([prisma.invoice.findUnique({ where: { id }, include: { payments: { orderBy: { date: "asc" } }, booking: true } }), getSettings()]);
  if (!inv) notFound();
  const d = inv.data as unknown as Data;
  const vat = gross(inv) - inv.net;
  const paid = paidSum(inv);
  const lines = d.lines.filter((l) => !["SUBTOTAL"].includes(l.kind));
  const hasDiscount = lines.some((l) => (l.discount ?? 0) > 0);
  const cols = hasDiscount ? 6 : 5;
  const credit = inv.type === "GUTSCHRIFT";
  const { to, greeting } = await mailTo(inv.bookingId, true);
  const kind = credit ? "Gutschrift" : "Rechnung";
  const mail = { bookingId: inv.bookingId, to, subject: `${kind} R-${inv.number}: ${d.job.eventName}`, filename: `${kind} R-${inv.number}.pdf`, body: `${greeting}\n\nanbei erhalten Sie unsere ${INVOICE_TYPES[inv.type]} R-${inv.number} für ${d.job.eventName}.${credit ? "" : ` Bitte überweisen Sie den Betrag bis zum ${inv.dueDate.toLocaleDateString("de-DE")}.`}\n\nVielen Dank für die Zusammenarbeit!` };
  return (
    <>
      <DocShell s={s}>
        <DocHeader
          s={s}
          recipient={d.job.address}
          title={`${INVOICE_TYPES[inv.type]}${inv.status === "STORNIERT" ? " (storniert)" : ""}`}
          meta={<>{credit ? "Gutschrift" : "Rechnung"} R-{inv.number} · Projekt #{d.job.number}<br />Datum {inv.date.toLocaleDateString("de-DE")}{!credit && <><br />zahlbar bis {inv.dueDate.toLocaleDateString("de-DE")}</>}{d.job.vatId && <><br />Ihre USt-IdNr. {d.job.vatId}</>}</>}
          project={{ number: d.job.number, eventName: d.job.eventName, organizer: d.job.organizer, location: d.job.location, days: d.job.days, contact: [d.job.contactName, d.job.contactPhone, d.job.contactEmail].filter(Boolean).join(" · "), owner: d.job.owner ?? null, updatedAt: d.job.updatedAt ?? null }}
          showProject={showProject}
          back={`/backoffice/anfragen/${inv.bookingId}?tab=kalkulation`}
          backLabel={`Projekt #${inv.booking.number}`}
          toggleHref={`/backoffice/rechnungen/${inv.id}${showProject ? "?kopf=0" : ""}`}
          mail={mail}
        />
        <p className="mt-6">Sehr geehrte Damen und Herren,<br />
          {inv.type === "ANZAHLUNG" ? `wie vereinbart berechnen wir Ihnen eine Anzahlung von ${n(inv.percent ?? 0)} % auf den Auftrag:` : credit ? `zu unserer Rechnung R-${d.ref?.number} schreiben wir Ihnen folgenden Betrag gut:` : s.rechnung_text}
        </p>
        <table className="mt-6 w-full">
          <thead><tr className="border-b-2 border-black text-left"><th className="py-1">Leistung</th><th className="text-right">Menge</th><th className="text-right">Faktor</th><th className="text-right">Einzel</th>{hasDiscount && inv.type !== "ANZAHLUNG" && <th className="text-right">Rabatt</th>}<th className="text-right">Gesamt</th></tr></thead>
          <tbody>
            {inv.type === "ANZAHLUNG" || credit ? (
              <tr className="border-b border-neutral-300">
                <td className="py-1.5" colSpan={cols - 1}>{inv.type === "ANZAHLUNG" ? `Anzahlung ${n(inv.percent ?? 0)} % auf Auftragssumme ${eur(d.basis ?? 0)} netto – ${d.job.eventName}` : `Gutschrift zu Rechnung R-${d.ref?.number}${inv.note ? ` – ${inv.note}` : ""}`}</td>
                <td className="py-1.5 text-right">{eur(inv.net)}</td>
              </tr>
            ) : (
              lines.map((l, i) =>
                l.kind === "HEADING" ? <tr key={i}><td colSpan={cols} className="pt-3 font-bold">{l.name}</td></tr>
                : l.kind === "NOTE" ? <tr key={i}><td colSpan={cols} className="py-1 text-xs italic text-neutral-600">{l.description || l.name}</td></tr>
                : (
                  <tr key={i} className="border-b border-neutral-300 align-top">
                    <td className="py-1.5" style={{ paddingLeft: (l.level ?? 0) * 16 }}>{l.name}{l.description && <div className="text-xs text-neutral-600">{l.description}</div>}</td>
                    <td className="py-1.5 text-right">{n(l.quantity)} {l.unit}</td>
                    <td className="py-1.5 text-right">{n(l.days)}</td>
                    <td className="py-1.5 text-right">{l.unitPrice ? eur(l.unitPrice) : "inkl."}</td>
                    {hasDiscount && <td className="py-1.5 text-right">{l.discount ? `${n(l.discount)} %` : ""}</td>}
                    <td className="py-1.5 text-right">{(l.discount ?? 0) >= 100 ? "rabattiert" : l.unitPrice ? eur(lineSum(l)) : ""}</td>
                  </tr>
                ),
              )
            )}
            {inv.type === "SCHLUSS" && (d.deductions ?? []).map((x) => (
              <tr key={x.number} className="border-b border-neutral-300"><td colSpan={cols - 1} className="py-1.5">abzüglich Anzahlung R-{x.number} vom {new Date(x.date).toLocaleDateString("de-DE")}</td><td className="py-1.5 text-right">−{eur(x.net)}</td></tr>
            ))}
          </tbody>
        </table>
        <div className="ml-auto mt-4 w-64 space-y-1">
          <div className="flex justify-between"><span>Netto</span><span>{eur(inv.net)}</span></div>
          <div className="flex justify-between"><span>MwSt. {n(inv.vatRate)} %</span><span>{eur(vat)}</span></div>
          <div className="flex justify-between border-t-2 border-black pt-1 font-bold"><span>{credit ? "Gutschrift" : "Rechnungsbetrag"}</span><span>{eur(gross(inv))}</span></div>
        </div>
        {!credit && <p className="mt-6">Bitte überweisen Sie den Betrag bis zum {inv.dueDate.toLocaleDateString("de-DE")} unter Angabe der Rechnungsnummer R-{inv.number}.</p>}
        {inv.note && !credit && <p className="mt-2 whitespace-pre-line">{inv.note}</p>}
        <p className="mt-8">Mit freundlichen Grüßen<br />{s.firma_name}</p>
      </DocShell>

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
