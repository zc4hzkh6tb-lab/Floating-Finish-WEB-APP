import type { ReactNode } from "react";
import type { Prisma } from "@prisma/client";
import { eur, fmtDay, lineSum } from "@/lib/labels";
import type { SettingKey } from "@/lib/settings";
import type { MailDefaults } from "@/components/MailDoc";
import { DocHeader, DocShell } from "../DocHeader";

export const OFFER_INCLUDE = { items: { orderBy: { position: "asc" as const } }, booking: { include: { days: { orderBy: { date: "asc" as const } }, organizerRef: true, owner: true } } } satisfies Prisma.OfferInclude;
export type OfferFull = Prisma.OfferGetPayload<{ include: typeof OFFER_INCLUDE }>;

type Line = { id: string; kind: string; level: number; name: string; description: string | null; quantity: number; unit: string; unitPrice: number; discount: number };

/** Positionen mit Gliederung, Zwischensummen und Gesamtsumme. */
export function OfferTable({ items, vatRate }: { items: Line[]; vatRate: number }) {
  const net = items.reduce((n, i) => n + lineSum(i), 0);
  const vat = (net * vatRate) / 100;
  const hasDiscount = items.some((i) => i.discount > 0);
  const cols = hasDiscount ? 6 : 5;
  return (
    <>
      <table className="mt-6 w-full">
        <thead><tr className="border-b-2 border-black text-left"><th className="py-1">Pos.</th><th>Leistung</th><th className="text-right">Menge</th><th className="text-right">Einzelpreis</th>{hasDiscount && <th className="text-right">Rabatt</th>}<th className="text-right">Gesamt</th></tr></thead>
        <tbody>
          {(() => {
            // Gliederung: Überschriften, Unterpositionen (eingerückt, Nummer 3.1), Zwischensummen
            let top = 0;
            let run = 0;
            const stack: string[] = [];
            const counts: number[] = [];
            return items.map((i) => {
              if (i.kind === "HEADING") return <tr key={i.id}><td colSpan={cols} className="pt-4 pb-1 font-bold">{i.name}</td></tr>;
              if (i.kind === "NOTE") return <tr key={i.id}><td /><td colSpan={cols - 1} className="py-1 text-xs italic text-neutral-600">{i.name}</td></tr>;
              if (i.kind === "SUBTOTAL") {
                const v = run;
                run = 0;
                return <tr key={i.id} className="border-b border-black"><td colSpan={cols - 1} className="py-1 text-right font-semibold">{i.name}</td><td className="text-right font-semibold">{eur(v)}</td></tr>;
              }
              run += lineSum(i);
              stack.length = i.level;
              counts.length = i.level + 1;
              counts[i.level] = (counts[i.level] ?? 0) + 1;
              if (i.level === 0) counts[0] = ++top;
              const no = [...stack, String(counts[i.level])].join(".");
              stack[i.level] = String(counts[i.level]);
              return (
                <tr key={i.id} className={`border-b border-neutral-300 align-top ${i.level ? "text-[12px] text-neutral-700" : ""}`}>
                  <td className="py-1.5">{no}</td>
                  <td className="py-1.5" style={{ paddingLeft: i.level * 16 }}>{i.name}{i.description && <div className="text-xs text-neutral-600">{i.description}</div>}</td>
                  <td className="py-1.5 text-right">{i.quantity.toLocaleString("de-DE")} {i.unit}</td>
                  <td className="py-1.5 text-right">{i.unitPrice ? eur(i.unitPrice) : "inkl."}</td>
                  {hasDiscount && <td className="py-1.5 text-right">{i.discount ? `${i.discount.toLocaleString("de-DE")} %` : ""}</td>}
                  <td className="py-1.5 text-right">{i.discount >= 100 ? "rabattiert" : i.unitPrice ? eur(lineSum(i)) : ""}</td>
                </tr>
              );
            });
          })()}
        </tbody>
      </table>
      <div className="ml-auto mt-4 w-64 space-y-1">
        <div className="flex justify-between"><span>Netto</span><span>{eur(net)}</span></div>
        <div className="flex justify-between"><span>MwSt. {vatRate.toLocaleString("de-DE")} %</span><span>{eur(vat)}</span></div>
        <div className="flex justify-between border-t-2 border-black pt-1 font-bold"><span>Gesamt</span><span>{eur(net + vat)}</span></div>
      </div>
    </>
  );
}

/** Angebot als Dokument – für Druckansicht im Backoffice (die Online-Ansicht ist die Auftraggebermappe). */
export function OfferSheet({ o, s, showProject, controls, footer }: { o: OfferFull; s: Record<SettingKey, string>; showProject: boolean; controls?: { back: string; backLabel: string; toggleHref: string; mail?: MailDefaults }; footer?: ReactNode }) {
  const b = o.booking;
  const org = b.organizerRef;
  return (
    <DocShell s={s}>
      <DocHeader
        s={s}
        recipient={org ? [org.name, org.contactName, org.street, [org.zip, org.city].filter(Boolean).join(" "), org.country].filter((x): x is string => !!x) : [b.organizer, b.contactName]}
        title={`${o.title}${o.variant ? ` – Variante ${o.variant}` : ""}`}
        meta={<>Angebot A-{o.number} · Projekt #{b.number}<br />Datum {o.createdAt.toLocaleDateString("de-DE")}{o.validUntil && <><br />gültig bis {fmtDay(o.validUntil)}</>}</>}
        project={{ number: b.number, eventName: b.eventName, organizer: b.organizer, location: b.eventLocation, days: b.days.map((d) => `${fmtDay(d.date)} ${d.startTime}–${d.endTime}`), contact: [b.contactName, b.contactPhone, b.contactEmail].filter(Boolean).join(" · "), owner: b.owner?.name ?? null, updatedAt: b.updatedAt.toISOString() }}
        showProject={showProject}
        back={controls?.back}
        backLabel={controls?.backLabel}
        toggleHref={controls?.toggleHref}
        mail={controls?.mail}
      />
      <p className="mt-6">Sehr geehrte Damen und Herren,</p>
      <p className="mt-2 whitespace-pre-line">{o.intro}</p>
      <OfferTable items={o.items} vatRate={o.vatRate} />
      <p className="mt-8 whitespace-pre-line">{o.outro}</p>
      <p className="mt-4">Mit freundlichen Grüßen<br />{s.firma_name}</p>
      {footer}
    </DocShell>
  );
}
