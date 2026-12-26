import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PHYSICAL } from "@/lib/stock";
import { canSeeBooking, isBackoffice } from "@/lib/access";
import { reportDamage } from "@/app/damage-actions";
import { PhotoInput } from "@/components/PhotoInput";
import { DAMAGE_STATUS } from "@/lib/labels";

export const dynamic = "force-dynamic";

export default async function SchadenPage({ searchParams }: { searchParams: Promise<{ job?: string; ok?: string; fehler?: string }> }) {
  const u = await requireUser();
  const sp = await searchParams;
  const job = sp.job && (await canSeeBooking(u, sp.job)) ? sp.job : "";
  const [articles, mine, jobs] = await Promise.all([
    job
      ? prisma.article.findMany({ where: { positions: { some: { bookingId: job } } }, orderBy: { name: "asc" }, select: { id: true, name: true, number: true } })
      : prisma.article.findMany({ where: { active: true, ...PHYSICAL }, orderBy: { name: "asc" }, select: { id: true, name: true, number: true } }),
    prisma.damageReport.findMany({ where: { reportedBy: u.name }, orderBy: { createdAt: "desc" }, take: 10, include: { article: true, unit: true } }),
    isBackoffice(u)
      ? prisma.bookingRequest.findMany({ where: { status: { notIn: ["ABGESAGT", "ABGERECHNET"] } }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, number: true, eventName: true } })
      : prisma.bookingRequest.findMany({ where: { staff: { some: { userId: u.id, status: { in: ["OFFEN", "ZUGESAGT"] } } } }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, number: true, eventName: true } }),
  ]);
  return (
    <div className="mx-4 mt-4 space-y-4">
      <h1 className="text-xl font-bold">⚠ Schaden melden</h1>
      {sp.ok && <div className="rounded-lg bg-emerald-600/20 px-3 py-2 text-sm text-emerald-400">Danke! Meldung S-{sp.ok} ist im Lager angekommen. Das Gerät ist gesperrt, bis es geprüft ist.</div>}
      {sp.fehler && <div className="rounded-lg bg-red-600/20 px-3 py-2 text-sm text-red-400">Bitte Artikel und Beschreibung angeben.</div>}
      <form action={reportDamage} className="space-y-3 rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        <input type="hidden" name="back" value="/app/schaden" />
        <label className="block text-sm">Job
          <select name="bookingId" defaultValue={job} className="input mt-1">
            <option value="">– ohne Job (im Lager) –</option>
            {jobs.map((j) => <option key={j.id} value={j.id}>#{j.number} {j.eventName}</option>)}
          </select>
        </label>
        <label className="block text-sm">Gerät scannen oder Inventarnummer (optional)
          <input name="code" placeholder="z. B. CAM-01 oder Seriennummer" className="input mt-1" />
        </label>
        <label className="block text-sm">Artikel
          <select name="articleId" className="input mt-1">
            <option value="">– wählen (entfällt, wenn oben ein Gerät erkannt wird) –</option>
            {articles.map((a) => <option key={a.id} value={a.id}>{a.number ? `${a.number} · ` : ""}{a.name}</option>)}
          </select>
        </label>
        <label className="block text-sm">Was ist passiert?
          <textarea name="text" rows={3} required className="input mt-1" placeholder="z. B. Stecker abgebrochen, Display gesprungen …" />
        </label>
        <PhotoInput />
        <button className="btn-primary w-full">Meldung absenden</button>
      </form>
      {mine.length > 0 && (
        <div className="space-y-1">
          <h2 className="font-semibold">Meine Meldungen</h2>
          {mine.map((r) => (
            <div key={r.id} className="flex justify-between rounded-lg border border-neutral-800 px-3 py-2 text-sm">
              <span>S-{r.number} · {r.article.name}{r.unit ? ` (${r.unit.inventoryNo ?? r.unit.serial ?? ""})` : ""}</span>
              <span className="text-xs text-neutral-400">{DAMAGE_STATUS[r.status] ?? r.status}</span>
            </div>
          ))}
        </div>
      )}
      {job && <Link href={`/app/projekt/${job}`} className="text-sm text-amber-400">← zurück zum Projekt</Link>}
    </div>
  );
}
