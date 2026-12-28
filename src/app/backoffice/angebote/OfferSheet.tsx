import type { ReactNode } from "react";
import type { Prisma } from "@prisma/client";
import { eur, fmtDay, lineSum } from "@/lib/labels";
import { contentOptions, type DocLook } from "@/lib/docDesign";
import { DocSheet } from "@/components/docs/DocSheet";
import { OfferTable } from "@/components/docs/content";

export const OFFER_INCLUDE = { items: { orderBy: { position: "asc" as const } }, booking: { include: { days: { orderBy: { date: "asc" as const } }, organizerRef: true, owner: true } } } satisfies Prisma.OfferInclude;
export type OfferFull = Prisma.OfferGetPayload<{ include: typeof OFFER_INCLUDE }>;

/** Angebot als Dokument – für Druckansicht im Backoffice (die Online-Ansicht ist die Auftraggebermappe). */
export function OfferSheet({ o, look, showProject, controls }: { o: OfferFull; look: DocLook; showProject: boolean; controls?: ReactNode }) {
  const b = o.booking;
  const org = b.organizerRef;
  const gross = o.items.reduce((n, i) => n + lineSum(i), 0) * (1 + o.vatRate / 100);
  const [date, until] = [o.createdAt.toLocaleDateString("de-DE"), o.validUntil ? fmtDay(o.validUntil) : ""];
  return (
    <DocSheet
      doc="angebot"
      look={look}
      title={`${o.title}${o.variant ? ` – Variante ${o.variant}` : ""}`}
      meta={[`Angebot A-${o.number} · Projekt #${b.number}`, `Datum ${date}`, until && `gültig bis ${until}`]}
      vars={{ nummer: `A-${o.number}`, datum: date, gueltig: until, einleitung: o.intro, schluss: o.outro, summe: eur(gross) }}
      recipient={org ? [org.name, org.contactName, org.street, [org.zip, org.city].filter(Boolean).join(" "), org.country].filter((x): x is string => !!x) : [b.organizer, b.contactName]}
      project={{ number: b.number, eventName: b.eventName, organizer: b.organizer, location: b.eventLocation, days: b.days.map((d) => `${fmtDay(d.date)} ${d.startTime}–${d.endTime}`), contact: [b.contactName, b.contactPhone, b.contactEmail].filter(Boolean).join(" · "), owner: b.owner?.name ?? null, updatedAt: b.updatedAt.toISOString() }}
      showProject={showProject}
      controls={controls}
    >
      <OfferTable items={o.items} vatRate={o.vatRate} o={contentOptions(look, "angebot")} />
    </DocSheet>
  );
}
