import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { canSeeBooking } from "@/lib/access";
import { prisma } from "@/lib/db";
import { TECH_ITEMS } from "@/lib/show";
import { saveTechCheck } from "@/app/team-show-actions";
import { SpeedTest } from "@/components/SpeedTest";

export const dynamic = "force-dynamic";

export default async function TechCheckPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ gespeichert?: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  if (!(await canSeeBooking(u, id))) notFound();
  const [b, last] = await Promise.all([
    prisma.bookingRequest.findUnique({ where: { id }, select: { id: true, eventName: true, internet: true } }),
    prisma.techCheck.findFirst({ where: { bookingId: id }, orderBy: { at: "desc" } }),
  ]);
  if (!b) notFound();
  const sp = await searchParams;
  return (
    <div className="mx-4 mt-4 space-y-3">
      <Link href={`/app/projekt/${b.id}`} className="text-sm text-amber-400">← {b.eventName}</Link>
      <h1 className="text-xl font-bold">Technik-Check vor Ort</h1>
      {sp.gespeichert && <p className="rounded-lg bg-emerald-600/20 px-3 py-2 text-sm text-emerald-400">Gespeichert. Das Protokoll ist im Büro sichtbar.</p>}
      {last && <p className="text-xs text-neutral-400">Letzter Check: {last.at.toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })} von {last.by}{last.uploadMbps != null ? ` · Upload ${last.uploadMbps} Mbit/s` : ""}</p>}
      {b.internet && <p className="text-xs text-neutral-400">Laut Anfrage: {b.internet}</p>}
      <form action={saveTechCheck} className="space-y-3 rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        <input type="hidden" name="bookingId" value={b.id} />
        <input type="hidden" name="back" value={`/app/projekt/${b.id}/technik`} />
        <label className="block text-sm">Verbindung<input name="connection" placeholder="z. B. Glasfaser VA, Bonding 4×5G, Starlink" className="input mt-1" /></label>
        <SpeedTest />
        <div className="space-y-1.5">
          {TECH_ITEMS.map((t, i) => (
            <label key={t} className="flex items-center gap-2 text-sm"><input type="checkbox" name={`item${i}`} className="size-5 accent-emerald-500" />{t}</label>
          ))}
        </div>
        <textarea name="notes" rows={3} placeholder="Auffälligkeiten, Absprachen mit dem Veranstalter …" className="input" />
        <button className="btn-primary w-full">Check speichern</button>
      </form>
    </div>
  );
}
