import Link from "next/link";
import { notFound } from "next/navigation";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { fmtSize } from "@/lib/uploadLimits";
import { PURCHASE_SOURCE, PURCHASE_STATUS, isCat } from "@/lib/purchases";
import { checkHints } from "@/lib/purchasesDb";
import { deletePurchase, setPurchaseStatus } from "../../purchase-actions";
import { Back, Page } from "../../ui";
import { PurchaseForm } from "../Form";
import { formOptions } from "../formData";
import { StockLines } from "../StockLines";

export const dynamic = "force-dynamic";
export const metadata = { title: "Eingangsrechnung" };

const day = (d: Date | null) => d?.toISOString().slice(0, 10) ?? "";
const show = (d: Date) => d.toLocaleDateString("de-DE", { timeZone: "UTC" });

export default async function PurchasePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; fehlt?: string; bestand?: string }> }) {
  const { level, perms } = await requireArea("einkauf");
  const { id } = await params;
  const sp = await searchParams;
  const inv = await prisma.purchaseInvoice.findUnique({ where: { id }, include: { lines: { orderBy: { sortOrder: "asc" } }, file: { select: { name: true, mime: true, size: true } } } });
  if (!inv) notFound();
  const [options, { hints, twin, iban }] = await Promise.all([formOptions(), checkHints(inv)]);
  const ro = level === "VIEW";
  const open = inv.status === "PRUEFEN";
  const file = `/backoffice/eingangsrechnungen/${id}/datei`;
  const status = (to: string, label: string, cls = "btn-ghost") => <form action={setPurchaseStatus}><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={to} /><button className={cls}>{label}</button></form>;
  return (
    <Page title={`E-${inv.number} ${inv.supplierName}`} back={<Back href="/backoffice/eingangsrechnungen" label="Eingangsrechnungen" />}>
      {sp.ok && <p role="status" className="rounded-lg border border-emerald-800 bg-emerald-500/10 p-3 text-sm text-emerald-200">Gespeichert.{!open && " Die Rechnung zählt jetzt in der Auswertung und in den zugeordneten Jobs."}</p>}
      {sp.fehlt && <p role="alert" className="rounded-lg border border-red-800 bg-red-500/10 p-3 text-sm text-red-200">Zwischengespeichert, aber noch nicht übernommen: Lieferant, Datum und mindestens eine Zeile mit Betrag müssen eingetragen sein.</p>}
      {twin && <p className="rounded-lg border border-red-800 bg-red-500/10 p-3 text-sm text-red-200">Diese Rechnungsnummer gibt es von diesem Lieferanten schon: <Link href={`/backoffice/eingangsrechnungen/${twin.id}`} className="underline">E-{twin.number}</Link>. Bitte prüfen, ob die Rechnung doppelt ist.</p>}
      {iban && <p className="rounded-lg border border-red-800 bg-red-500/10 p-3 text-sm text-red-200">Die Bankverbindung ist anders als beim Lieferanten hinterlegt. Auf der Rechnung steht {iban.now}, hinterlegt ist {iban.known}. Bitte vor dem Bezahlen beim Lieferanten nachfragen.</p>}
      {hints.length > 0 && <ul className="space-y-1 rounded-lg border border-amber-700 bg-amber-500/10 p-3 text-sm text-amber-100">{hints.map((h) => <li key={h}>{h}</li>)}</ul>}

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">{PURCHASE_STATUS[inv.status]}{inv.status === "BEZAHLT" && inv.paidAt && ` am ${show(inv.paidAt)}`}</span>
        <span className="text-neutral-500">· {PURCHASE_SOURCE[inv.source]} · erfasst von {inv.createdBy}</span>
        {!ro && (
          <div className="ml-auto flex flex-wrap items-end gap-2">
            {inv.status === "OFFEN" && (
              <form action={setPurchaseStatus} className="flex items-center gap-2">
                <input type="hidden" name="id" value={id} /><input type="hidden" name="status" value="BEZAHLT" />
                <input type="date" name="paidAt" aria-label="Bezahlt am" defaultValue={new Date().toISOString().slice(0, 10)} className="input !w-40 !py-1.5" />
                <button className="btn-primary !px-4 !py-2 text-sm">Als bezahlt markieren</button>
              </form>
            )}
            {inv.status === "BEZAHLT" && status("OFFEN", "Doch nicht bezahlt")}
            {!open && status("PRUEFEN", "Zurück auf „zu prüfen“")}
            {open && <form action={deletePurchase}><input type="hidden" name="id" value={id} /><button className="btn-ghost !border-red-900 text-red-400">Löschen</button></form>}
          </div>
        )}
      </div>

      <div className={inv.file && inv.file.mime !== "text/xml" ? "grid gap-6 xl:grid-cols-[1.25fr_1fr]" : ""}>
        <PurchaseForm
          key={`${inv.status}-${inv.lines[0]?.id ?? ""}`}
          head={{ id, status: inv.status, supplierName: inv.supplierName, invoiceNo: inv.invoiceNo ?? "", date: day(inv.date), dueDate: day(inv.dueDate), vat: inv.vat, note: inv.note ?? "" }}
          lines={inv.lines.map((l) => ({ id: l.id, stocked: !!l.stockedAt, name: l.name, quantity: l.quantity, net: l.net, vatRate: l.vatRate, category: isCat(l.category) ? l.category : "SONSTIGES", bookingId: l.bookingId, articleId: l.articleId, covers: l.covers }))}
          readOnly={ro}
          {...options}
        />
        {inv.file && (
          <aside className="mt-4 space-y-2 xl:mt-0">
            <a href={file} target="_blank" className="btn-ghost inline-block max-w-full truncate">{inv.file.mime === "text/xml" ? "⤓" : "↗"} {inv.file.name} ({fmtSize(inv.file.size)})</a>
            {inv.file.mime === "application/pdf" && <iframe src={file} title="Rechnung" className="hidden h-[75vh] w-full rounded-lg border border-neutral-800 bg-white xl:block" />}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {inv.file.mime.startsWith("image/") && <img src={file} alt="Rechnung" className="w-full rounded-lg border border-neutral-800" />}
          </aside>
        )}
      </div>
      {!open && <StockLines lines={inv.lines} error={sp.bestand} canBook={perms.material === "EDIT" || perms.material === "REQUEST"} />}
    </Page>
  );
}
