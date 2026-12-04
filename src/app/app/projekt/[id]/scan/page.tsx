import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { canSeeBooking } from "@/lib/access";
import { prisma } from "@/lib/db";
import { scanStatus } from "@/lib/scan";
import { Scanner } from "@/components/Scanner";

export const dynamic = "force-dynamic";

export default async function TeamScan({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  if (!(await canSeeBooking(u, id))) notFound();
  const b = await prisma.bookingRequest.findUnique({ where: { id }, select: { id: true, eventName: true } });
  if (!b) notFound();
  return (
    <div className="mx-4 mt-4 space-y-3">
      <Link href={`/app/projekt/${b.id}`} className="text-sm text-amber-400">← {b.eventName}</Link>
      <h1 className="text-xl font-bold">Packen & Rückgabe</h1>
      <Scanner bookingId={b.id} initial={await scanStatus(b.id)} />
      <Link href={`/app/schaden?job=${b.id}`} className="block rounded-xl border border-red-900 px-3 py-3 text-center text-sm text-red-300">⚠ Schaden melden</Link>
    </div>
  );
}
