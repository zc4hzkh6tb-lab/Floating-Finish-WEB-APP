import { requireArea } from "@/lib/gate";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { loadDocLook } from "@/lib/docDesignDb";
import { mailTo, siteOrigin } from "@/lib/project";
import { DocControls, projectShown } from "../../../DocControls";
import { OFFER_INCLUDE, OfferSheet } from "../../OfferSheet";

export const dynamic = "force-dynamic";

export default async function OfferPrint({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kopf?: string }> }) {
  await requireArea("angebote");
  const { id } = await params;
  const [o, look] = await Promise.all([prisma.offer.findUnique({ where: { id }, include: OFFER_INCLUDE }), loadDocLook()]);
  if (!o) notFound();
  const shown = projectShown(look, "angebot", (await searchParams).kopf);
  const { to, greeting } = await mailTo(o.bookingId);
  const link = o.publicToken ? `\n\nOnline ansehen und annehmen: ${await siteOrigin()}/angebot/${o.publicToken}` : "";
  const mail = { bookingId: o.bookingId, offerId: o.id, to, subject: `Angebot A-${o.number}: ${o.booking.eventName}`, filename: `Angebot A-${o.number}.pdf`, body: `${greeting}\n\nanbei erhalten Sie unser Angebot A-${o.number} für ${o.booking.eventName}.${link}\n\nBei Fragen sind wir gerne für Sie da.` };
  return <OfferSheet o={o} look={look} showProject={shown} controls={<DocControls back={`/backoffice/angebote/${o.id}`} backLabel={`Angebot A-${o.number} bearbeiten`} href={`/backoffice/angebote/${o.id}/druck`} shown={shown} mail={mail} />} />;
}
