import { notFound } from "next/navigation";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { scanStatus } from "@/lib/scan";
import { Scanner } from "@/components/Scanner";
import { Back, Page } from "../../../ui";

export const dynamic = "force-dynamic";

export default async function ScanPage({ params }: { params: Promise<{ id: string }> }) {
  await requireArea("jobs");
  const { id } = await params;
  const b = await prisma.bookingRequest.findUnique({ where: { id }, select: { id: true, number: true, eventName: true } });
  if (!b) notFound();
  return (
    <Page title={`Scannen · #${b.number} ${b.eventName}`} intro={<Back href={`/backoffice/anfragen/${b.id}?tab=positionen`} label={`Job #${b.number}`} />}>
      <div className="max-w-2xl">
        <Scanner bookingId={b.id} initial={await scanStatus(b.id)} />
        <p className="mt-3 text-xs text-neutral-500">QR-Etiketten druckst du im Inventar am Artikel („Etiketten“). Handscanner funktionieren wie eine Tastatur: Feld anklicken und scannen. Bei Mengenartikeln ohne Einzelgeräte (Kabel) vorher die Menge eintragen.</p>
      </div>
    </Page>
  );
}
