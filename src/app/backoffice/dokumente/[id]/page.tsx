import { requireArea } from "@/lib/gate";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { DOC_TYPES, eur } from "@/lib/labels";
import { getSettings } from "@/lib/settings";
import type { DocData, DocLine } from "@/lib/documents";
import { PrintButton } from "../../PrintButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dokument" };

const n = (x: number, d = 1) => x.toLocaleString("de-DE", { maximumFractionDigits: d });

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  await requireArea("jobs");
  const { id } = await params;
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
  const priced = type === "AUFTRAGSBESTAETIGUNG";
  const physical = type !== "AUFTRAGSBESTAETIGUNG";
  const recipient = type === "ZUMIETANFRAGE" && data.supplier ? [data.supplier.name, data.supplier.contactName, ...data.supplier.address].filter(Boolean) : data.job.address;
  const lineTotal = (l: DocLine) => l.quantity * l.days * l.unitPrice;
  const net = data.lines.filter((l) => l.kind !== "SUBTOTAL" && l.kind !== "HEADING" && l.kind !== "NOTE").reduce((x, l) => x + lineTotal(l), 0);
  const vatRate = Number(s.mwst) || 19;
  const weight = data.lines.reduce((x, l) => x + (l.weightKg ?? 0) * l.quantity, 0);
  const volume = data.lines.reduce((x, l) => x + (l.volumeL ?? 0) * l.quantity, 0);
  const missing = data.lines.filter((l) => l.kind === "ARTICLE" && (l.weightKg == null || l.volumeL == null)).length;

  // Packliste: nach Kategorie gruppiert
  const groups = new Map<string, DocLine[]>();
  for (const l of data.lines) groups.set(l.category, [...(groups.get(l.category) ?? []), l]);

  return (
    <div className="mx-auto min-h-screen max-w-3xl bg-white px-10 py-10 text-[13px] text-black print:p-0">
      <div className="flex justify-between">
        <div className="text-xs text-neutral-600">{s.firma_name} · {s.firma_adresse.replace(/\n/g, " · ")}</div>
        {back}
      </div>
      <div className="mt-8 flex justify-between">
        <div className="whitespace-pre-line">{recipient.join("\n")}</div>
        <div className="text-right">
          <div className="text-xl font-bold">{s.firma_name}</div>
          <div className="whitespace-pre-line text-xs">{s.firma_adresse}</div>
          <div className="text-xs">{s.firma_kontakt}</div>
        </div>
      </div>
      <div className="mt-10 flex items-end justify-between">
        <h1 className="text-xl font-bold">{DOC_TYPES[type] ?? type}</h1>
        <div className="text-right text-xs">D-{doc.number} · Job #{data.job.number}<br />Datum {doc.createdAt.toLocaleDateString("de-DE")}</div>
      </div>
      <p className="mt-1 text-xs text-neutral-600">{data.job.eventName} · {data.job.location}</p>
      <ul className="mt-1 text-xs text-neutral-600">{data.job.days.map((d) => <li key={d}>{d}</li>)}</ul>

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
                    <td className="pl-2" style={{ paddingLeft: 8 + (l.level ?? 0) * 16 }}>{(l.level ?? 0) > 0 && "└ "}{l.name}{l.bundle && <span className="ml-1 text-[10px] uppercase text-neutral-500">Set</span>}{l.rentIn && <span className="ml-1 rounded bg-black px-1 text-[10px] font-bold text-white">ZUMIETE</span>}</td>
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
              {priced ? <><th className="text-right">Tage</th><th className="text-right">Einzel</th><th className="text-right">Gesamt</th></> : <th className="text-right">Gewicht</th>}
            </tr>
          </thead>
          <tbody>
            {data.lines.map((l, i) =>
              l.kind === "HEADING" ? (
                <tr key={i}><td colSpan={6} className="pt-3 font-bold">{l.name}</td></tr>
              ) : l.kind === "NOTE" ? (
                <tr key={i}><td colSpan={6} className="py-1 text-xs italic text-neutral-600">{l.description || l.name}</td></tr>
              ) : l.kind === "SUBTOTAL" ? (
                priced ? <tr key={i} className="border-b border-black"><td colSpan={5} className="py-1 text-right font-semibold">{l.name || "Zwischensumme"}</td><td className="text-right font-semibold">{eur(data.lines.slice(0, i).reduce((x, p, j) => (j > data.lines.slice(0, i).map((q) => q.kind).lastIndexOf("SUBTOTAL") && !["HEADING", "NOTE", "SUBTOTAL"].includes(p.kind) ? x + lineTotal(p) : x), 0))}</td></tr> : null
              ) : (
                <tr key={i} className="border-b border-neutral-300 align-top">
                  <td className="py-1.5 font-mono text-xs">{l.number}</td>
                  <td className="py-1.5" style={{ paddingLeft: (l.level ?? 0) * 16 }}>{(l.level ?? 0) > 0 && "└ "}{l.name}{l.description && <div className="text-xs text-neutral-600">{l.description}</div>}</td>
                  <td className="py-1.5 text-right">{n(l.quantity)} {l.unit}</td>
                  {priced ? (
                    <><td className="py-1.5 text-right">{n(l.days)}</td><td className="py-1.5 text-right">{eur(l.unitPrice)}</td><td className="py-1.5 text-right">{eur(lineTotal(l))}</td></>
                  ) : (
                    <td className="py-1.5 text-right text-xs">{l.weightKg != null ? `${n(l.weightKg * l.quantity)} kg` : "–"}</td>
                  )}
                </tr>
              ),
            )}
            {data.lines.length === 0 && <tr><td colSpan={6} className="py-4 text-center text-neutral-500">Keine Positionen.</td></tr>}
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
      {priced && <p className="mt-8">Mit freundlichen Grüßen<br />{s.firma_name}</p>}
      <p className="mt-12 border-t border-neutral-300 pt-2 text-center text-[10px] text-neutral-500">{s.firma_name} · {s.firma_kontakt} · {s.firma_bank}</p>
    </div>
  );
}
