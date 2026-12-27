import Link from "next/link";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { eur } from "@/lib/labels";
import { INVOICE_STATUS, INVOICE_TYPES, gross, paidSum } from "@/lib/pricing";
import { Page } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rechnungen" };

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  await requireArea("angebote");
  const { filter = "offen" } = await searchParams;
  const now = new Date();
  const all = await prisma.invoice.findMany({ orderBy: { number: "desc" }, include: { payments: true, booking: { select: { id: true, number: true, eventName: true, organizer: true } } }, take: 500 });
  const list = all.filter((i) => (filter === "offen" ? i.status === "OFFEN" : filter === "ueberfaellig" ? i.status === "OFFEN" && i.dueDate < now : true));
  const openSum = all.filter((i) => i.status === "OFFEN").reduce((n, i) => n + gross(i) - paidSum(i), 0);
  const overdue = all.filter((i) => i.status === "OFFEN" && i.dueDate < now);
  const year = now.getFullYear();
  const yearNet = all.filter((i) => i.status !== "STORNIERT" && i.date.getFullYear() === year).reduce((n, i) => n + i.net, 0);
  const tab = (k: string, l: string) => <Link href={`?filter=${k}`} className={`rounded-full border px-3 py-1 text-sm ${filter === k ? "border-amber-500 bg-amber-500 font-semibold text-black" : "border-neutral-700"}`}>{l}</Link>;
  return (
    <Page
      title="Rechnungen & offene Posten"
      intro="Rechnungen erstellst du im Job unten bei „Dokumente erstellen und drucken“. Zahlungen buchst du in der Rechnung."
      actions={<a href={`/backoffice/rechnungen/export?jahr=${year}`} className="btn-ghost">⤓ Export {year} (CSV für Steuerbüro)</a>}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-neutral-800 p-4"><div className="text-xs text-neutral-400">Offen (brutto)</div><div className="text-2xl font-bold">{eur(openSum)}</div></div>
        <div className={`rounded-xl border p-4 ${overdue.length ? "border-red-800" : "border-neutral-800"}`}><div className="text-xs text-neutral-400">Überfällig</div><div className="text-2xl font-bold">{overdue.length} · {eur(overdue.reduce((n, i) => n + gross(i) - paidSum(i), 0))}</div></div>
        <div className="rounded-xl border border-neutral-800 p-4"><div className="text-xs text-neutral-400">Umsatz {year} (netto, berechnet)</div><div className="text-2xl font-bold">{eur(yearNet)}</div></div>
      </div>
      <div className="flex gap-2">{tab("offen", "Offen")}{tab("ueberfaellig", "Überfällig")}{tab("alle", "Alle")}</div>
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="ff-cards w-full text-left text-sm">
          <thead className="bg-neutral-900 text-xs text-neutral-400">
            <tr><th className="p-3">Nr.</th><th className="p-3">Art</th><th className="p-3">Job</th><th className="p-3">Datum</th><th className="p-3">fällig</th><th className="p-3 text-right">brutto</th><th className="p-3 text-right">offen</th><th className="p-3">Status</th></tr>
          </thead>
          <tbody>
            {list.map((i) => {
              const rest = gross(i) - paidSum(i);
              const late = i.status === "OFFEN" && i.dueDate < now;
              return (
                <tr key={i.id} className="border-t border-neutral-800 hover:bg-neutral-900">
                  <td className="ff-first ff-bare p-3"><Link href={`/backoffice/rechnungen/${i.id}`} className="font-mono text-amber-400">R-{i.number}</Link></td>
                  <td className="p-3">{INVOICE_TYPES[i.type]}{i.percent ? ` ${i.percent} %` : ""}</td>
                  <td className="ff-main p-3"><Link href={`/backoffice/anfragen/${i.booking.id}?tab=kalkulation`} className="hover:text-amber-400">#{i.booking.number} {i.booking.eventName}</Link><div className="text-xs text-neutral-500">{i.booking.organizer}</div></td>
                  <td className="p-3">{i.date.toLocaleDateString("de-DE")}</td>
                  <td className={`p-3 ${late ? "font-semibold text-red-400" : ""}`}>{i.dueDate.toLocaleDateString("de-DE")}</td>
                  <td className="p-3 text-right">{eur(gross(i))}</td>
                  <td className="p-3 text-right">{i.status === "OFFEN" ? eur(rest) : "–"}</td>
                  <td className="p-3">{late ? <span className="text-red-400">überfällig</span> : INVOICE_STATUS[i.status]}</td>
                </tr>
              );
            })}
            {list.length === 0 && <tr><td colSpan={8} className="p-6 text-center text-neutral-500">Keine Rechnungen.</td></tr>}
          </tbody>
        </table>
      </div>
    </Page>
  );
}
