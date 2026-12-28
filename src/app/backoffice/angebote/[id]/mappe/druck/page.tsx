import { notFound } from "next/navigation";
import { FolderSheet } from "@/components/FolderSheet";
import { MailDoc, PdfButton } from "@/components/MailDoc";
import { prisma } from "@/lib/db";
import { FOLDER_PARTS, type Folder, type PartKey } from "@/lib/folder";
import { loadDocLook } from "@/lib/docDesignDb";
import { buildFolder } from "@/lib/folderDb";
import { requireArea } from "@/lib/gate";
import { offerExpired } from "@/lib/offers";
import { portalUrl } from "@/lib/portal";
import { mailTo, siteOrigin } from "@/lib/project";
import { PrintButton } from "../../../../PrintButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Auftraggebermappe" };

/** Mappe als Dokument: ganz oder ein einzelner Teil (?teil=), zum Drucken, als PDF und per Mail. */
export default async function FolderPrint({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ teil?: string; stand?: string; mail?: string }> }) {
  await requireArea("angebote");
  const { id } = await params;
  const sp = await searchParams;
  const o = await prisma.offer.findUnique({ where: { id }, include: { booking: { select: { eventName: true, portalToken: true } } } });
  if (!o) notFound();
  const confirmed = o.status === "ANGENOMMEN" && !!o.accepted && sp.stand !== "aktuell";
  const [f, look, to, origin] = await Promise.all([confirmed ? (o.accepted as unknown as Folder) : buildFolder(id), loadDocLook(), mailTo(o.bookingId), siteOrigin()]);
  if (!f) notFound();
  const only = sp.teil && Object.hasOwn(FOLDER_PARTS, sp.teil) ? (sp.teil as PartKey) : undefined;
  const part = only && f.parts.find((p) => p.key === only);
  if (only && !part) notFound();
  const link = o.publicToken && o.status === "VERSENDET" && !offerExpired(o) ? `${origin}/angebot/${o.publicToken}` : null;
  const portal = o.publicToken && o.booking.portalToken ? portalUrl(origin, o.booking.portalToken) : null;
  const filename = `${part ? part.title : f.title} A-${o.number}.pdf`;
  const mail = {
    bookingId: o.bookingId, offerId: only ? undefined : o.id, to: to.to, subject: `${part ? part.title : `Angebot A-${o.number}`}: ${o.booking.eventName}`, filename,
    body: part
      ? `${to.greeting}\n\nanbei erhalten Sie „${part.title}“ zu ${o.booking.eventName}.\n\nBei Fragen sind wir gerne für Sie da.`
      : `${to.greeting}\n\nanbei erhalten Sie unser Angebot A-${o.number} für ${o.booking.eventName} als Mappe. Darin steht alles Wichtige zusammengefasst, auch was Sie vor Ort bereitstellen.${link ? `\n\nHier können Sie die Mappe online ansehen und das Angebot verbindlich bestätigen:\n${link}` : ""}\n\nBei Fragen sind wir gerne für Sie da.`,
  };
  const controls = (
    <>
      <PrintButton back={`/backoffice/angebote/${o.id}/mappe`} backLabel="Mappe bearbeiten" />
      {!only && !link && o.status !== "ANGENOMMEN" ? <><PdfButton filename={filename} /><span className="text-sm text-neutral-600">{o.publicToken && o.status === "VERSENDET" ? "Das Angebot ist abgelaufen. Bitte zuerst „Gültig bis“ im Angebot verlängern." : "Zum Verschicken in der Mappe auf „An den Kunden schicken“ tippen."}</span></> : <MailDoc d={mail} start={sp.mail === "1"} />}
      {confirmed && <span className="text-sm font-bold text-emerald-700">✓ Stand der Bestätigung</span>}
    </>
  );
  return <FolderSheet f={f} look={look} link={link} portal={portal} controls={controls} only={only} />;
}
