import { notFound } from "next/navigation";
import { acceptOffer, declineOffer } from "@/app/angebot-actions";
import { ConfirmBar } from "@/components/ConfirmBar";
import { FolderSheet } from "@/components/FolderSheet";
import { PdfButton } from "@/components/MailDoc";
import { SignaturePad } from "@/components/SignaturePad";
import { prisma } from "@/lib/db";
import type { Folder } from "@/lib/folder";
import { onColor } from "@/lib/design";
import { lookAccent } from "@/lib/docDesign";
import { loadDocLook } from "@/lib/docDesignDb";
import { buildFolder, folderHash, offerSum } from "@/lib/folderDb";
import { eur } from "@/lib/labels";
import { offerExpired } from "@/lib/offers";
import { portalUrl } from "@/lib/portal";
import { siteOrigin } from "@/lib/project";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ihr Angebot", robots: { index: false } };

const box = "rounded-lg border-2 p-5";
const inp = "mt-1 w-full rounded border border-neutral-400 bg-white px-3 py-2 text-base";

/** Auftraggebermappe für den Kunden mit verbindlicher Online-Bestätigung. */
export default async function PublicOffer({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ danke?: string; fehler?: string; geaendert?: string }> }) {
  const { token } = await params;
  const sp = await searchParams;
  const [o, s, look] = await Promise.all([prisma.offer.findUnique({ where: { publicToken: token }, include: { booking: { select: { organizer: true, contactName: true, portalToken: true } } } }), getSettings(), loadDocLook()]);
  if (!o || o.status === "ENTWURF") notFound();
  if (!o.viewedAt) await prisma.offer.update({ where: { id: o.id }, data: { viewedAt: new Date() } });
  // Nach der Bestätigung gilt der gespeicherte Stand, auch wenn das Büro später etwas ändert
  const f = o.status === "ANGENOMMEN" && o.accepted ? (o.accepted as unknown as Folder) : (await buildFolder(o.id))!;
  const open = o.status === "VERSENDET" && !offerExpired(o);
  const origin = await siteOrigin();
  const link = open ? `${origin}/angebot/${token}` : null;
  const portal = o.booking.portalToken ? portalUrl(origin, o.booking.portalToken) : null;
  const others = await prisma.offer.findMany({ where: { bookingId: o.bookingId, publicToken: { not: null }, id: { not: o.id }, status: { in: ["VERSENDET", "ANGENOMMEN"] } }, select: { publicToken: true, variant: true, number: true } });

  const confirm =
    o.status === "ANGENOMMEN" ? (
      <div className={`${box} border-emerald-700`}>
        <h2 className="text-xl font-bold">✓ Verbindlich bestätigt</h2>
        <p className="mt-2">Bestätigt{o.acceptedBy && <> von {o.acceptedBy}</>}{o.acceptedAt && <> am {o.acceptedAt.toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "long", timeStyle: "short" })} Uhr</>}.</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {o.signature && <img src={o.signature} alt="Unterschrift" className="mt-2 h-20" />}
        {sp.danke && <p className="mt-2">Vielen Dank! Wir melden uns mit allen weiteren Details.</p>}
        {portal && <p className="mt-2"><a href={portal} className="font-bold underline">Weiter zum Kundenportal</a></p>}
      </div>
    ) : o.status === "ABGELEHNT" ? (
      <p className={`${box} border-black font-bold`}>Dieses Angebot ist nicht mehr aktiv.{sp.danke && " Danke für Ihre Rückmeldung."}</p>
    ) : !open ? (
      <p className={`${box} border-black font-bold`}>Dieses Angebot ist abgelaufen. Bitte sprechen Sie uns an: {s.firma_kontakt}</p>
    ) : (
      <form className={`${box} space-y-4 text-sm`} style={{ borderColor: "var(--ff-accent)" }}>
        <input type="hidden" name="token" value={token} />
        <input type="hidden" name="stand" value={folderHash(f)} />
        <h2 className="text-xl font-bold">{f.confirmTitle}</h2>
        <p className="whitespace-pre-line">{f.confirmText}</p>
        {sp.geaendert && <p role="alert" className="font-bold text-red-700">Das Angebot wurde geändert, während Sie es gelesen haben. Sie sehen jetzt den neuen Stand. Bitte prüfen Sie ihn und bestätigen Sie noch einmal.</p>}
        {sp.fehler && <p role="alert" className="font-bold text-red-700">Bitte Namen eintragen und den Haken setzen.</p>}
        <label className="block font-medium">Vor- und Nachname<input name="name" autoComplete="name" required defaultValue={o.booking.contactName} className={inp} /></label>
        <label className="flex items-start gap-3"><input type="checkbox" name="agree" required className="mt-0.5 size-5 shrink-0" />Ich habe die Mappe geprüft und darf diesen Auftrag für {o.booking.organizer} erteilen.</label>
        <details>
          <summary className="cursor-pointer underline">Anmerkung oder Unterschrift (freiwillig)</summary>
          <div className="mt-3 space-y-3">
            <label className="block">Anmerkung<textarea name="note" rows={2} className={inp} /></label>
            <SignaturePad />
          </div>
        </details>
        <button formAction={acceptOffer} className="w-full rounded-lg px-5 py-4 text-base font-bold" style={{ background: "var(--ff-accent)", color: "var(--ff-on-accent)" }}>Jetzt Angebot verbindlich bestätigen</button>
        <details className="text-center">
          <summary className="cursor-pointer list-none p-2 text-neutral-600 underline">Doch nicht? Angebot ablehnen</summary>
          <p className="mt-2">Damit ist das Angebot für Sie beendet. Den Grund können Sie oben als Anmerkung eintragen.</p>
          <button formAction={declineOffer} formNoValidate className="mt-2 rounded-lg border border-neutral-500 px-4 py-2">Ja, Angebot ablehnen</button>
        </details>
      </form>
    );
  const controls = (
    <>
      <PdfButton filename={`Auftraggebermappe A-${o.number}.pdf`} label="Als PDF öffnen" />
      {portal && <a href={portal} className="rounded border border-neutral-400 px-3 py-1.5 text-sm">Kundenportal</a>}
      {others.map((x) => <a key={x.publicToken} href={`/angebot/${x.publicToken}`} className="text-sm underline">Variante {x.variant ?? x.number}</a>)}
    </>
  );
  return (
    <div className={open ? "pb-20 print:pb-0" : ""} style={{ "--ff-accent": lookAccent(look), "--ff-on-accent": onColor(lookAccent(look)) } as React.CSSProperties}>
      <FolderSheet f={f} look={look} link={link} portal={portal} confirm={confirm} controls={controls} />
      {open && <ConfirmBar target="bestaetigen" price={eur(offerSum(f.offer).gross)} />}
    </div>
  );
}
