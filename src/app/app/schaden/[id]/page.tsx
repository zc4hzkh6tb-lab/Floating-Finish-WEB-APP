import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isBackoffice } from "@/lib/access";
import { permsOf } from "@/lib/gate";
import { damageColleagues, fmtWhen } from "@/lib/damage";
import { DAMAGE_STATUS } from "@/lib/labels";
import { unitLabel } from "@/lib/scan";
import { supplementDamage } from "@/app/damage-actions";
import { DamageCc, DamageFacts } from "@/components/DamageForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Schadensmeldung" };

/** Eine Meldung ansehen: wer sie geschrieben oder bekommen hat und wer im Backoffice das Inventar sieht. */
export default async function SchadenDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; fehler?: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const r = await prisma.damageReport.findUnique({ where: { id }, include: { article: true, unit: true, teams: true, booking: { select: { number: true, eventName: true } }, notices: { select: { userId: true, seenAt: true, user: { select: { name: true } } } } } });
  if (!r) notFound();
  const own = r.reporterId ? r.reporterId === u.id : r.reportedBy === u.name;
  const material = isBackoffice(u) && (await permsOf(u)).material !== "NONE";
  const mine = r.notices.find((n) => n.userId === u.id);
  if (!own && !material && !mine) notFound();
  if (mine && !mine.seenAt) await prisma.damageNotice.updateMany({ where: { reportId: id, userId: u.id, seenAt: null }, data: { seenAt: new Date() } });

  const canEdit = r.reporterId === u.id && r.status === "OFFEN";
  const people = canEdit ? await damageColleagues([u.id, ...r.notices.map((n) => n.userId)]) : [];
  const facts: [string, string | null | undefined][] = [
    ["Was", r.text],
    ["Wie", r.cause],
    ["Wann", r.happenedAt && `${fmtWhen(r.happenedAt)} Uhr`],
    ["Wo", r.place],
    ["Job", r.booking && `#${r.booking.number} ${r.booking.eventName}`],
    ["Team", r.teams.map((t) => t.name).join(", ")],
    ["Gemeldet", `${r.reportedBy}, ${fmtWhen(r.createdAt)} Uhr`],
    ["Informiert", r.notices.map((n) => n.user.name).join(", ")],
    ["Ergebnis", r.resolution],
  ];
  return (
    <div className="mx-4 mt-4 space-y-4">
      <Link href="/app/schaden" className="text-sm text-amber-400">← Schäden</Link>
      <div>
        <p className="text-sm text-neutral-400">S-{r.number} · {DAMAGE_STATUS[r.status] ?? r.status}</p>
        <h1 className="text-xl font-bold">{r.quantity > 1 ? `${r.quantity}× ` : ""}{r.article.name}{r.unit ? ` (${unitLabel(r.unit)})` : ""}</h1>
      </div>
      {sp.ok && <div className="rounded-lg bg-emerald-600/20 px-3 py-2 text-sm text-emerald-400">Gespeichert.</div>}
      {sp.fehler && <div className="rounded-lg bg-red-600/20 px-3 py-2 text-sm text-red-400">Bitte angeben, was passiert ist.</div>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {r.photo && <img src={r.photo} alt="Schadensfoto" className="w-full rounded-xl" />}
      <dl className="space-y-2 rounded-xl border border-neutral-800 bg-neutral-900 p-3 text-sm">
        {facts.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="grid grid-cols-[5.5rem_1fr] gap-2"><dt className="text-neutral-500">{k}</dt><dd className="whitespace-pre-line break-words">{v}</dd></div>
        ))}
      </dl>
      {canEdit && (
        <details className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
          <summary className="cursor-pointer text-sm font-semibold">Meldung ergänzen</summary>
          <form action={supplementDamage} className="mt-3 space-y-3">
            <input type="hidden" name="reportId" value={r.id} />
            <DamageFacts key={sp.ok ?? ""} value={{ text: r.text, cause: r.cause, place: r.place, happenedAt: r.happenedAt?.toISOString() ?? null }} />
            <DamageCc key={r.notices.length} people={people} />
            <button className="btn-primary w-full">Speichern</button>
          </form>
        </details>
      )}
      {material && <Link href={`/backoffice/inventar/schaeden?alle=1#s-${r.number}`} className="btn-ghost block text-center text-sm">Im Backoffice bearbeiten</Link>}
    </div>
  );
}
