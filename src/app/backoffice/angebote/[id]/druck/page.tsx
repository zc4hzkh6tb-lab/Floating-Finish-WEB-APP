import { requireArea } from "@/lib/gate";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { mailTo, siteOrigin } from "@/lib/project";
import { OFFER_INCLUDE, OfferSheet } from "../../OfferSheet";

export const dynamic = "force-dynamic";

export default async function OfferPrint({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kopf?: string }> }) {
  await requireArea("angebote");
  const { id } = await params;
  const showProject = (await searchParams).kopf !== "0";
  const [o, s] = await Promise.all([prisma.offer.findUnique({ where: { id }, include: OFFER_INCLUDE }), getSettings()]);
  if (!o) notFound();
  const { to, greeting } = await mailTo(o.bookingId);
  const link = o.publicToken ? `\n\nOnline ansehen und annehmen: ${await siteOrigin()}/angebot/${o.publicToken}` : "";
  const mail = { bookingId: o.bookingId, offerId: o.id, to, subject: `Angebot A-${o.number}: ${o.booking.eventName}`, filename: `Angebot A-${o.number}.pdf`, body: `${greeting}\n\nanbei erhalten Sie unser Angebot A-${o.number} für ${o.booking.eventName}.${link}\n\nBei Fragen sind wir gerne für Sie da.` };
  return <OfferSheet o={o} s={s} showProject={showProject} controls={{ back: `/backoffice/angebote/${o.id}`, backLabel: `Angebot A-${o.number} bearbeiten`, toggleHref: `/backoffice/angebote/${o.id}/druck${showProject ? "?kopf=0" : ""}`, mail }} />;
}
