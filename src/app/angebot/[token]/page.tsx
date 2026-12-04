import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { OFFER_INCLUDE, OfferSheet } from "@/app/backoffice/angebote/OfferSheet";
import { acceptOffer, declineOffer, respondOffer } from "@/app/angebot-actions";
import { SignaturePad } from "@/components/SignaturePad";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ihr Angebot", robots: { index: false } };

/** Öffentliche Angebotsansicht für den Kunden mit Online-Annahme und Unterschrift. */
export default async function PublicOffer({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ danke?: string; fehler?: string }> }) {
  const { token } = await params;
  const sp = await searchParams;
  const [o, s] = await Promise.all([prisma.offer.findUnique({ where: { publicToken: token }, include: OFFER_INCLUDE }), getSettings()]);
  if (!o || o.status === "ENTWURF") notFound();
  if (!o.viewedAt) await prisma.offer.update({ where: { id: o.id }, data: { viewedAt: new Date() } });
  const expired = !!o.validUntil && o.validUntil < new Date() && o.status === "VERSENDET";
  const others = await prisma.offer.findMany({ where: { bookingId: o.bookingId, publicToken: { not: null }, id: { not: o.id }, status: { in: ["VERSENDET", "ANGENOMMEN"] } }, select: { publicToken: true, variant: true, number: true } });
  const footer = (
    <div className="mt-10 rounded-lg border-2 border-black p-4 print:hidden">
      {others.length > 0 && <p className="mb-3 text-sm">Weitere Varianten: {others.map((x) => <a key={x.publicToken} href={`/angebot/${x.publicToken}`} className="mr-2 underline">Variante {x.variant ?? x.number}</a>)}</p>}
      {o.status === "ANGENOMMEN" ? (
        <div>
          <p className="font-bold">✓ Angenommen am {o.acceptedAt?.toLocaleDateString("de-DE")} von {o.acceptedBy}.</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {o.signature && <img src={o.signature} alt="Unterschrift" className="mt-2 h-20" />}
          {sp.danke && <p className="mt-2">Vielen Dank! Wir melden uns mit allen weiteren Details.</p>}
        </div>
      ) : o.status === "ABGELEHNT" ? (
        <p className="font-bold">Dieses Angebot ist nicht mehr aktiv.{sp.danke && " Danke für Ihre Rückmeldung."}</p>
      ) : expired ? (
        <p className="font-bold">Dieses Angebot ist abgelaufen. Bitte sprechen Sie uns an: {s.firma_kontakt}</p>
      ) : (
        <form action={respondOffer} className="space-y-3 text-sm">
          <input type="hidden" name="token" value={token} />
          <h2 className="text-lg font-bold">Angebot annehmen</h2>
          {sp.fehler && <p className="text-red-600">Bitte Namen eintragen und die Bestätigung anhaken.</p>}
          <label className="block">Ihr Name<input name="name" className="mt-1 w-full rounded border border-neutral-400 px-2 py-1.5" /></label>
          <label className="block">Anmerkung (optional)<textarea name="note" rows={2} className="mt-1 w-full rounded border border-neutral-400 px-2 py-1.5" /></label>
          <SignaturePad />
          <label className="flex items-start gap-2"><input type="checkbox" name="agree" className="mt-1" />Ich nehme das Angebot A-{o.number} verbindlich an und bin berechtigt, dies für {o.booking.organizer} zu tun.</label>
          <div className="flex flex-wrap gap-2">
            <button formAction={acceptOffer} className="rounded bg-black px-4 py-2 font-semibold text-white">Verbindlich annehmen</button>
            <button formAction={declineOffer} className="rounded border border-black px-4 py-2">Ablehnen</button>
          </div>
        </form>
      )}
    </div>
  );
  return <OfferSheet o={o} s={s} showProject footer={footer} />;
}
