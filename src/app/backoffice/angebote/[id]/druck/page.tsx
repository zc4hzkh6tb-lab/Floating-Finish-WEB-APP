import { requireArea } from "@/lib/gate";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { OFFER_INCLUDE, OfferSheet } from "../../OfferSheet";

export const dynamic = "force-dynamic";

export default async function OfferPrint({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kopf?: string }> }) {
  await requireArea("angebote");
  const { id } = await params;
  const showProject = (await searchParams).kopf !== "0";
  const [o, s] = await Promise.all([prisma.offer.findUnique({ where: { id }, include: OFFER_INCLUDE }), getSettings()]);
  if (!o) notFound();
  return <OfferSheet o={o} s={s} showProject={showProject} controls={{ back: `/backoffice/angebote/${o.id}`, backLabel: `Angebot A-${o.number} bearbeiten`, toggleHref: `/backoffice/angebote/${o.id}/druck${showProject ? "?kopf=0" : ""}` }} />;
}
