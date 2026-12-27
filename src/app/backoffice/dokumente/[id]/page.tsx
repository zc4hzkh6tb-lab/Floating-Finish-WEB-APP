import { requireArea } from "@/lib/gate";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { DOC_TYPES, PRICED_DOCS, eur, lineSum } from "@/lib/labels";
import { getSettings } from "@/lib/settings";
import type { DocData, DocLine } from "@/lib/documents";
import { PrintButton } from "../../PrintButton";
import { mailTo } from "@/lib/project";
import { DocHeader, DocShell } from "../../DocHeader";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dokument" };

const n = (x: number, d = 1) => x.toLocaleString("de-DE", { maximumFractionDigits: d });

export default async function DocumentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kopf?: string }> }) {
  await requireArea("jobs");
  const { id } = await params;
  const showProject = (await searchParams).kopf !== "0";
  const [doc, s] = await Promise.all([prisma.document.findUnique({ where: { id }, include: { booking: true } }), getSettings()]);
  if (!doc) notFound();
  const data = doc.data as unknown as DocData | null;
  const back = <PrintButton back={`/backoffice/anfragen/${doc.bookingId}?tab=plaene`} backLabel={`Job #${doc.booking.number}`} />;
  if (!data) {
    return (
      <div className="mx-auto max-w-3xl bg-white px-10 py-10 text-black">
        {back}
        <h1 className="mt-6 text-xl font-bold">{doc.title}</h1>
        <p className="mt-2 text-sm">Dieses Dokument wurde vor der Dokumentenfunktion angelegt und hat keinen gespeicherten Inhalt.{doc.note && <><br />Notiz: {doc.note}</>}</p>
      </div>
    );
  }
  const type = doc.type;
  const priced = PRICED_DOCS.has(type);
  const physical = !priced && type !== "ANFRAGE";
  const hasDiscount = priced && data.lines.some((l) => (l.discount ?? 0) > 0);
  const cols = priced ? (hasDiscount ? 7 : 6) : 4;
  const recipient = type === "ZUMIETANFRAGE" && data.supplier ? [data.supplier.name, data.supplier.contactName, ...data.supplier.address].filter(Boolean) : data.job.address;
  const lineTotal = (l: DocLine) => lineSum(l);
  const net = data.lines.filter((l) => l.kind !== "SUBTOTAL" && l.kind !== "HEADING" && l.kind !== "NOTE").reduce((x, l) => x + lineTotal(l), 0);
  const vatRate = Number(s.mwst) || 19;
  const weight = data.lines.reduce((x, l) => x + (l.weightKg ?? 0) * l.quantity, 0);
  const volume = data.lines.reduce((x, l) => x + (l.volumeL ?? 0) * l.quantity, 0);
  const missing = data.lines.filter((l) => l.kind === "ARTICLE" && (l.weightKg == null || l.volumeL == null)).length;

  // Packliste: nach Kategorie gruppiert
  const groups = new Map<string, DocLine[]>();
  for (const l of data.lines) groups.set(l.category, [...(groups.get(l.category) ?? []), l]);

  const due = new Date(doc.createdAt.getTime() + (parseInt(s.rechnung_zahlungsziel, 10) || 14) * 864e5);
  const prefix = type === "RECHNUNG" ? "R" : "D";
  const label = DOC_TYPES[type] ?? type;
  const dm = await mailTo(doc.bookingId, type === "RECHNUNG");
  const to = type === "ZUMIETANFRAGE" ? data.supplier?.email ?? "" : dm.to;
  const mail = { bookingId: doc.bookingId, to, subject: `${label} ${prefix}-${doc.number}: ${data.job.eventName}`, filename: `${label} ${prefix}-${doc.number}.pdf`.replace(/\//g, "-"), body: `${type === "ZUMIETANFRAGE" ? "Hallo," : dm.greeting}\n\nanbei erhalten Sie ${label} ${prefix}-${doc.number} zu ${data.job.eventName}.` };
  return (
    <DocShell s={s}>
      <DocHeader
        s={s}
        recipient={recipient.filter((x): x is string => !!x)}
        title={DOC_TYPES[type] ?? type}
        meta={<>{type === "RECHNUNG" ? "Rechnung" : "Dokument"} {prefix}-{doc.number} · Projekt #{data.job.number}<br />Datum {doc.createdAt.toLocaleDateString("de-DE")}{type === "RECHNUNG" && <><br />zahlbar bis {due.toLocaleDateString("de-DE")}</>}</>}
        project={{ number: data.job.number, eventName: data.job.eventName, organizer: data.job.organizer, location: data.job.location, days: data.job.days, contact: [data.job.contactName, data.job.contactPhone, data.job.contactEmail].filter(Boolean).join(" · "), owner: data.job.owner ?? null, updatedAt: data.job.updatedAt ?? null }}
        showProject={showProject}
        back={`/backoffice/anfragen/${doc.bookingId}?tab=positionen`}
        backLabel={`Projekt #${doc.booking.number}`}
        toggleHref={`/backoffice/dokumente/${doc.id}${showProject ? "?kopf=0" : ""}`}
        mail={mail}
      />

      {type === "ANFRAGE" && <p className="mt-6">Sehr geehrte Damen und Herren,<br />vielen Dank für Ihre Anfrage. Wir haben folgende Leistungen für Sie aufgenommen und melden uns mit dem Angebot:</p>}
      {type === "RECHNUNG" && <p className="mt-6">Sehr geehrte Damen und Herren,<br />{s.rechnung_text}</p>}
      {type === "AUFTRAGSBESTAETIGUNG" && <p className="mt-6">Sehr geehrte Damen und Herren,<br />vielen Dank für Ihren Auftrag. Wir bestätigen Ihnen folgende Leistungen:</p>}
      {type === "ZUMIETANFRAGE" && <p className="mt-6">Hallo{data.supplier?.contactName ? ` ${data.supplier.contactName}` : ""},<br />für die oben genannte Veranstaltung möchten wir folgendes Material anfragen. Bitte schicken Sie uns Verfügbarkeit und Preis.</p>}
      {type === "LIEFERSCHEIN" && <p className="mt-6">Wir liefern Ihnen für die oben genannte Veranstaltung folgendes Material:</p>}
      {doc.note && <p className="mt-2 whitespace-pre-line">{doc.note}</p>}

      {type === "PACKLISTE" ? (
        [...groups].map(([cat, ls]) => (
          <div key={cat} className="mt-5 break-inside-avoid">
            <h2 className="border-b-2 border-black text-sm font-bold">{cat}</h2>
            <table className="w-full">
              <tbody>
                {ls.map((l, i) => (
                  <tr key={i} className="border-b border-neutral-300">
                    <td className="w-6 py-1"><span className="inline-block size-3.5 border border-black" /></td>
                    <td className="w-12 text-right font-semibold">{n(l.quantity)}×</td>
                    <td className="pl-2 font-mono text-xs">{l.number}</td>
                    <td className="pl-2" style={{ paddingLeft: 8 + (l.level ?? 0) * 16 }}>{(l.level ?? 0) > 0 && "└ "}{l.name}{l.bundle && <span className="ml-1 text-[10px] uppercase text-neutral-500">{l.fixed ? "feste Einheit" : "Set"}</span>}{l.rentIn && <span className="ml-1 rounded bg-black px-1 text-[10px] font-bold text-white">ZUMIETE</span>}{l.unit === "Pers." && l.description && <span className="ml-1 rounded border border-black px-1 text-[10px] uppercase">{l.description}</span>}</td>
                    <td className="text-xs text-neutral-600">{l.storage}</td>
                    <td className="text-right text-xs">{l.weightKg != null ? `${n(l.weightKg * l.quantity)} kg` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))
      ) : (
        <table className="mt-6 w-full">
          <thead>
            <tr className="border-b-2 border-black text-left">
              <th className="py-1">Nr.</th><th>Bezeichnung</th><th className="text-right">Menge</th>
              {priced ? <><th className="text-right">Tage</th><th className="text-right">Einzel</th>{hasDiscount && <th className="text-right">Rabatt</th>}<th className="text-right">Gesamt</th></> : physical ? <th className="text-right">Gewicht</th> : <th />}
            </tr>
          </thead>
          <tbody>
            {data.lines.map((l, i) =>
              l.kind === "HEADING" ? (
                <tr key={i}><td colSpan={cols} className="pt-3 font-bold">{l.name}</td></tr>
              ) : l.kind === "NOTE" ? (
                <tr key={i}><td colSpan={cols} className="py-1 text-xs italic text-neutral-600">{l.description || l.name}</td></tr>
              ) : l.kind === "SUBTOTAL" ? (
                priced ? <tr key={i} className="border-b border-black"><td colSpan={cols - 1} className="py-1 text-right font-semibold">{l.name || "Zwischensumme"}</td><td className="text-right font-semibold">{eur(data.lines.slice(0, i).reduce((x, p, j) => (j > data.lines.slice(0, i).map((q) => q.kind).lastIndexOf("SUBTOTAL") && !["HEADING", "NOTE", "SUBTOTAL"].includes(p.kind) ? x + lineTotal(p) : x), 0))}</td></tr> : null
              ) : (
                <tr key={i} className="border-b border-neutral-300 align-top">
                  <td className="py-1.5 font-mono text-xs">{l.number}</td>
                  <td className="py-1.5" style={{ paddingLeft: (l.level ?? 0) * 16 }}>{(l.level ?? 0) > 0 && "└ "}{l.name}{l.description && <div className="text-xs text-neutral-600">{l.description}</div>}</td>
                  <td className="py-1.5 text-right">{n(l.quantity)} {l.unit}</td>
                  {priced ? (
                    <><td className="py-1.5 text-right">{n(l.days)}</td><td className="py-1.5 text-right">{l.unitPrice ? eur(l.unitPrice) : "inkl."}</td>{hasDiscount && <td className="py-1.5 text-right">{l.discount ? `${n(l.discount)} %` : ""}</td>}<td className="py-1.5 text-right">{(l.discount ?? 0) >= 100 ? "rabattiert" : l.unitPrice ? eur(lineTotal(l)) : ""}</td></>
                  ) : physical ? (
                    <td className="py-1.5 text-right text-xs">{l.weightKg != null ? `${n(l.weightKg * l.quantity)} kg` : "–"}</td>
                  ) : <td />}
                </tr>
              ),
            )}
            {data.lines.length === 0 && <tr><td colSpan={cols} className="py-4 text-center text-neutral-500">Keine Positionen.</td></tr>}
          </tbody>
        </table>
      )}

      {priced && (
        <div className="ml-auto mt-4 w-64 space-y-1">
          <div className="flex justify-between"><span>Netto</span><span>{eur(net)}</span></div>
          <div className="flex justify-between"><span>MwSt. {vatRate} %</span><span>{eur((net * vatRate) / 100)}</span></div>
          <div className="flex justify-between border-t-2 border-black pt-1 font-bold"><span>Gesamt</span><span>{eur(net * (1 + vatRate / 100))}</span></div>
        </div>
      )}
      {physical && (
        <div className="mt-5 flex gap-8 border-t-2 border-black pt-2 text-sm font-semibold">
          <span>Gesamtgewicht ca. {n(weight)} kg</span>
          <span>Volumen ca. {n(volume / 1000, 2)} m³</span>
          {missing > 0 && <span className="font-normal text-neutral-500">({missing} Artikel ohne Gewicht/Maße)</span>}
        </div>
      )}
      {type === "LIEFERSCHEIN" && (
        <div className="mt-16 grid grid-cols-2 gap-12 text-xs">
          <div className="border-t border-black pt-1">Übergeben (Datum, Unterschrift)</div>
          <div className="border-t border-black pt-1">Erhalten (Datum, Unterschrift)</div>
        </div>
      )}
      {type === "RECHNUNG" && <p className="mt-6">Bitte überweisen Sie den Betrag bis zum {due.toLocaleDateString("de-DE")} unter Angabe der Rechnungsnummer R-{doc.number}.</p>}
      {(priced || type === "ANFRAGE") && <p className="mt-8">Mit freundlichen Grüßen<br />{s.firma_name}</p>}
    </DocShell>
  );
}
