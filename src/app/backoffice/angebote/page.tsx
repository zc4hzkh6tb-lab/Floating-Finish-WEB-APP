import { requireArea } from "@/lib/gate";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { OFFER_STATUS, eur, lineSum } from "@/lib/labels";
import { Page } from "../ui";
import { RowLink } from "../RowLink";
import { StatusBadge } from "../StatusBadge";

export const dynamic = "force-dynamic";
export const metadata = { title: "Angebote" };

const STYLE = { ENTWURF: "bg-neutral-700 text-neutral-200", VERSENDET: "bg-sky-800 text-sky-100", ANGENOMMEN: "bg-emerald-700 text-emerald-50", ABGELEHNT: "bg-red-800 text-red-100" } as const;

export default async function AngebotePage() {
  await requireArea("angebote");
  const offers = await prisma.offer.findMany({ orderBy: { createdAt: "desc" }, include: { items: true, booking: { include: { days: { orderBy: { date: "asc" }, take: 1 }, owner: true } } } });
  return (
    <Page title="Angebote" intro="Angebote entstehen aus einer Anfrage (Button „Angebot aus Anfrage erstellen“) und lassen sich frei bearbeiten.">
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="ff-cards w-full text-sm">
          <thead className="bg-neutral-900 text-left text-xs text-neutral-400"><tr><th className="p-2">Nr.</th><th className="p-2">Anfrage</th><th className="p-2">VA-Datum</th><th className="p-2">Erstellt</th><th className="p-2">Bearbeiter</th><th className="p-2 text-right">Netto</th><th className="p-2">Angebot</th><th className="p-2">Job</th></tr></thead>
          <tbody>
            {offers.map((o) => (
              <RowLink key={o.id} href={`/backoffice/angebote/${o.id}`} className="border-t border-neutral-800">
                <td className="ff-first ff-bare p-2"><Link href={`/backoffice/angebote/${o.id}`} className="text-amber-400">A-{o.number}</Link></td>
                <td className="ff-main p-2"><Link href={`/backoffice/anfragen/${o.bookingId}`} className="hover:underline">#{o.booking.number} {o.booking.eventName}</Link><div className="text-xs text-neutral-500">{o.booking.organizer}</div></td>
                <td className="p-2">{o.booking.days[0]?.date.toLocaleDateString("de-DE", { timeZone: "UTC" }) ?? "–"}</td>
                <td className="p-2">{o.createdAt.toLocaleDateString("de-DE")}<div className="text-xs text-neutral-500">{o.title}</div></td>
                <td className="p-2 text-neutral-300">{o.booking.owner?.name ?? "–"}</td>
                <td className="p-2 text-right">{eur(o.items.reduce((n, i) => n + lineSum(i), 0))}</td>
                <td className="p-2"><span className={`rounded px-2 py-0.5 text-xs ${STYLE[o.status]}`}>{OFFER_STATUS[o.status]}</span></td>
                <td className="p-2"><StatusBadge status={o.booking.status} /></td>
              </RowLink>
            ))}
            {offers.length === 0 && <tr><td colSpan={8} className="p-4 text-center text-neutral-500">Noch keine Angebote.</td></tr>}
          </tbody>
        </table>
      </div>
    </Page>
  );
}
