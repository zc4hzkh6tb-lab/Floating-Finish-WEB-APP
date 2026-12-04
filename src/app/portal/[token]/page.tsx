import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { eur, fmtDay, OFFER_STATUS, STATUS_LABEL } from "@/lib/labels";
import { gross, INVOICE_STATUS, INVOICE_TYPES, paidSum } from "@/lib/pricing";
import { RUNDOWN_KINDS } from "@/lib/show";
import { portalUpload } from "@/app/portal-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Kundenportal", robots: { index: false } };

const box = "rounded-xl border border-neutral-200 bg-white p-4 shadow-sm";

/** Öffentliches Kundenportal über geheimen Link: Status, Termine, Ablauf, Angebote, Rechnungen, Dateien. */
export default async function Portal({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ ok?: string; fehler?: string }> }) {
  const { token } = await params;
  const sp = await searchParams;
  const [b, s] = await Promise.all([
    prisma.bookingRequest.findUnique({
      where: { portalToken: token },
      include: {
        days: { orderBy: { date: "asc" } },
        rundown: { orderBy: [{ date: "asc" }, { sortOrder: "asc" }] },
        offers: { where: { publicToken: { not: null }, status: { not: "ENTWURF" } }, orderBy: { number: "asc" }, select: { number: true, title: true, status: true, variant: true, publicToken: true } },
        invoices: { where: { status: { not: "STORNIERT" } }, orderBy: { number: "asc" }, include: { payments: true } },
        files: { orderBy: { createdAt: "desc" }, select: { id: true, name: true, size: true, uploadedBy: true, createdAt: true } },
      },
    }),
    getSettings(),
  ]);
  if (!b) notFound();
  return (
    <div className="min-h-screen bg-neutral-100 text-neutral-900">
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        <header className="pt-4">
          <p className="text-sm text-neutral-500">{s.firma_name} · Kundenportal</p>
          <h1 className="text-2xl font-bold">{b.eventName}</h1>
          <p className="text-sm">Projekt #{b.number} · {b.eventLocation} · Status: <b>{STATUS_LABEL[b.status]}</b></p>
        </header>

        <section className={box}>
          <h2 className="font-semibold">Termine</h2>
          <ul className="mt-2 text-sm">{b.days.map((d) => <li key={d.id}>{fmtDay(d.date)} · {d.startTime}–{d.endTime} Uhr</li>)}</ul>
        </section>

        {b.rundown.length > 0 && (
          <section className={box}>
            <h2 className="font-semibold">Sendeablauf</h2>
            <table className="mt-2 w-full text-sm"><tbody>{b.rundown.map((r) => (
              <tr key={r.id} className="border-t border-neutral-100"><td className="w-24 py-1 text-neutral-500">{r.date ? fmtDay(r.date).slice(0, 2) + " " : ""}{r.time ?? ""}</td><td className="py-1"><span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ background: RUNDOWN_KINDS[r.kind]?.color }} />{r.title}</td><td className="text-right text-neutral-500">{RUNDOWN_KINDS[r.kind]?.label}</td></tr>
            ))}</tbody></table>
          </section>
        )}

        {b.offers.length > 0 && (
          <section className={box}>
            <h2 className="font-semibold">Angebote</h2>
            <ul className="mt-2 space-y-1 text-sm">{b.offers.map((o) => <li key={o.number} className="flex justify-between gap-2"><a href={`/angebot/${o.publicToken}`} className="text-blue-700 underline">A-{o.number} {o.title}{o.variant ? ` (Variante ${o.variant})` : ""}</a><span>{OFFER_STATUS[o.status]}</span></li>)}</ul>
          </section>
        )}

        {b.invoices.length > 0 && (
          <section className={box}>
            <h2 className="font-semibold">Rechnungen</h2>
            <table className="mt-2 w-full text-sm"><tbody>{b.invoices.map((i) => {
              const open = gross(i) - paidSum(i);
              return <tr key={i.id} className="border-t border-neutral-100"><td className="py-1">{INVOICE_TYPES[i.type] ?? i.type} R-{i.number}</td><td>{i.date.toLocaleDateString("de-DE")}</td><td className="text-right">{eur(gross(i))}</td><td className="w-36 text-right">{i.status === "BEZAHLT" || open <= 0.005 ? "bezahlt" : `${INVOICE_STATUS[i.status]} · fällig ${i.dueDate.toLocaleDateString("de-DE")}`}</td></tr>;
            })}</tbody></table>
          </section>
        )}

        <section className={box}>
          <h2 className="font-semibold">Dateien (Logos, Grafiken, Sponsoren)</h2>
          {sp.ok && <p className="mt-2 rounded bg-green-50 p-2 text-sm text-green-800">Danke, die Dateien sind bei uns angekommen.</p>}
          {sp.fehler === "gross" && <p className="mt-2 rounded bg-red-50 p-2 text-sm text-red-700">Mindestens eine Datei war größer als 4 MB oder es waren mehr als 5 auf einmal und wurde nicht übernommen.</p>}
          {sp.fehler === "voll" && <p className="mt-2 rounded bg-red-50 p-2 text-sm text-red-700">Es sind schon zu viele Dateien hochgeladen. Bitte sprechen Sie uns an.</p>}
          <form action={portalUpload} className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <input type="hidden" name="token" value={token} />
            <input type="file" name="file" multiple className="text-sm" />
            <button className="rounded bg-neutral-900 px-3 py-1.5 font-medium text-white">Hochladen</button>
            <span className="text-xs text-neutral-500">bis 5 Dateien je 4 MB</span>
          </form>
          {b.files.length > 0 && <ul className="mt-3 space-y-1 text-sm">{b.files.map((f) => <li key={f.id} className="flex justify-between gap-2"><a href={`/dateien/${f.id}?t=${token}`} className="truncate text-blue-700 underline">{f.name}</a><span className="shrink-0 text-xs text-neutral-500">{Math.ceil(f.size / 1024)} KB · {f.uploadedBy} · {f.createdAt.toLocaleDateString("de-DE")}</span></li>)}</ul>}
        </section>

        <p className="pb-6 text-center text-xs text-neutral-500">Fragen? {s.firma_kontakt}</p>
      </div>
    </div>
  );
}
