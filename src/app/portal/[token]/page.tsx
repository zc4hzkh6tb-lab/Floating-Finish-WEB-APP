import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { Blocks } from "@/components/site/Blocks";
import { loadDesign } from "@/lib/designDb";
import { getSettings } from "@/lib/settings";
import { eur, fmtDay, OFFER_STATUS, STATUS_LABEL } from "@/lib/labels";
import { gross, INVOICE_STATUS, INVOICE_TYPES, paidSum } from "@/lib/pricing";
import { RUNDOWN_KINDS } from "@/lib/show";
import { FileUpload } from "@/components/FileUpload";
import { fmtSize } from "@/lib/uploadLimits";

export const dynamic = "force-dynamic";
export const metadata = { title: "Kundenportal", robots: { index: false } };

const box = "rounded-xl border border-neutral-700 bg-neutral-900 p-4 shadow-sm";

/** Öffentliches Kundenportal über geheimen Link: Status, Termine, Ablauf, Angebote, Rechnungen, Dateien. */
export default async function Portal({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [b, s, d] = await Promise.all([
    prisma.bookingRequest.findUnique({
      where: { portalToken: token },
      include: {
        days: { orderBy: { date: "asc" } },
        rundown: { orderBy: [{ date: "asc" }, { sortOrder: "asc" }] },
        offers: { where: { publicToken: { not: null }, status: { not: "ENTWURF" } }, orderBy: { number: "asc" }, select: { number: true, title: true, status: true, variant: true, publicToken: true } },
        invoices: { where: { status: { not: "STORNIERT" } }, orderBy: { number: "asc" }, include: { payments: true } },
        files: { where: { complete: true }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, size: true, uploadedBy: true, createdAt: true } },
      },
    }),
    getSettings(),
    loadDesign(),
  ]);
  if (!b) notFound();
  return (
    <div className="text-neutral-100">
      <Blocks blocks={d.pages.portal} d={d} />
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        <header className="pt-4">
          <p className="text-sm text-neutral-500">{s.firma_name} · Kundenportal</p>
          <h1 className="text-2xl font-bold">{b.eventName}</h1>
          <p className="text-sm">Projekt #{b.number} · {b.eventLocation} · Status: <b>{STATUS_LABEL[b.status]}</b></p>
        </header>

        <section className={box}>
          <h2 className="font-semibold">Termine</h2>
          <ul className="mt-2 text-sm">{b.days.map((x) => <li key={x.id}>{fmtDay(x.date)} · {x.startTime}–{x.endTime} Uhr</li>)}</ul>
        </section>

        {b.rundown.length > 0 && (
          <section className={box}>
            <h2 className="font-semibold">Sendeablauf</h2>
            <table className="mt-2 w-full text-sm"><tbody>{b.rundown.map((r) => (
              <tr key={r.id} className="border-t border-neutral-800"><td className="w-24 py-1 text-neutral-500">{r.date ? fmtDay(r.date).slice(0, 2) + " " : ""}{r.time ?? ""}</td><td className="py-1"><span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ background: RUNDOWN_KINDS[r.kind]?.color }} />{r.title}</td><td className="text-right text-neutral-500">{RUNDOWN_KINDS[r.kind]?.label}</td></tr>
            ))}</tbody></table>
          </section>
        )}

        {b.offers.length > 0 && (
          <section className={box}>
            <h2 className="font-semibold">Angebote</h2>
            <ul className="mt-2 space-y-1 text-sm">{b.offers.map((o) => <li key={o.number} className="flex justify-between gap-2"><a href={`/angebot/${o.publicToken}`} className="text-amber-400 underline">A-{o.number} {o.title}{o.variant ? ` (Variante ${o.variant})` : ""}</a><span>{OFFER_STATUS[o.status]}</span></li>)}</ul>
          </section>
        )}

        {b.invoices.length > 0 && (
          <section className={box}>
            <h2 className="font-semibold">Rechnungen</h2>
            <table className="mt-2 w-full text-sm"><tbody>{b.invoices.map((i) => {
              const open = gross(i) - paidSum(i);
              return <tr key={i.id} className="border-t border-neutral-800"><td className="py-1">{INVOICE_TYPES[i.type] ?? i.type} R-{i.number}</td><td>{i.date.toLocaleDateString("de-DE")}</td><td className="text-right">{eur(gross(i))}</td><td className="w-36 text-right">{i.status === "BEZAHLT" || open <= 0.005 ? "bezahlt" : `${INVOICE_STATUS[i.status]} · fällig ${i.dueDate.toLocaleDateString("de-DE")}`}</td></tr>;
            })}</tbody></table>
          </section>
        )}

        <section className={box}>
          <h2 className="font-semibold">Dateien (Logos, Grafiken, Werbevideos)</h2>
          <FileUpload token={token} />
          {b.files.length > 0 && <ul className="mt-3 space-y-1 text-sm">{b.files.map((f) => <li key={f.id} className="flex justify-between gap-2"><a href={`/dateien/${f.id}?t=${token}`} className="truncate text-amber-400 underline">{f.name}</a><span className="shrink-0 text-xs text-neutral-500">{fmtSize(f.size)} · {f.uploadedBy} · {f.createdAt.toLocaleDateString("de-DE")}</span></li>)}</ul>}
        </section>

        <p className="pb-6 text-center text-xs text-neutral-500">Fragen? {s.firma_kontakt}</p>
      </div>
    </div>
  );
}
