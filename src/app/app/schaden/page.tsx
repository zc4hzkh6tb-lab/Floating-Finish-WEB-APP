import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canSeeBooking, isBackoffice } from "@/lib/access";
import { damageChoices } from "@/lib/damage";
import { DamageForm } from "@/components/DamageForm";
import { DAMAGE_STATUS } from "@/lib/labels";
import { unitLabel } from "@/lib/scan";

export const dynamic = "force-dynamic";
export const metadata = { title: "Schaden melden" };

export default async function SchadenPage({ searchParams }: { searchParams: Promise<{ job?: string; ok?: string; fehler?: string }> }) {
  const u = await requireUser();
  const sp = await searchParams;
  const job = sp.job && (await canSeeBooking(u, sp.job)) ? sp.job : "";
  const include = { article: { select: { name: true } }, unit: true } as const;
  const [choices, mine, notices] = await Promise.all([
    damageChoices(u.id, isBackoffice(u) ? { OR: [{ status: { notIn: ["ABGESAGT", "ABGERECHNET"] } }, { id: job }] } : { staff: { some: { userId: u.id, status: { in: ["OFFEN", "ZUGESAGT"] } } } }),
    prisma.damageReport.findMany({ where: { OR: [{ reporterId: u.id }, { reporterId: null, reportedBy: u.name }] }, orderBy: { createdAt: "desc" }, take: 10, omit: { photo: true }, include }),
    prisma.damageNotice.findMany({ where: { userId: u.id }, orderBy: { createdAt: "desc" }, take: 20, include: { report: { omit: { photo: true }, include } } }),
  ]);
  const Row = ({ r, fresh }: { r: (typeof mine)[number]; fresh?: boolean }) => (
    <Link href={`/app/schaden/${r.id}`} className={`flex justify-between gap-2 rounded-lg border px-3 py-2 text-sm ${fresh ? "border-red-700" : "border-neutral-800"}`}>
      <span>{fresh && <b className="text-red-400">neu · </b>}S-{r.number} · {r.quantity > 1 ? `${r.quantity}× ` : ""}{r.article.name}{r.unit ? ` (${unitLabel(r.unit)})` : ""}</span>
      <span className="shrink-0 text-xs text-neutral-400">{DAMAGE_STATUS[r.status] ?? r.status}</span>
    </Link>
  );
  return (
    <div className="mx-4 mt-4 space-y-4">
      <h1 className="text-xl font-bold">⚠ Schaden melden</h1>
      {sp.ok && <div className="rounded-lg bg-emerald-600/20 px-3 py-2 text-sm text-emerald-400">Danke! Meldung S-{sp.ok} ist angekommen, die Zuständigen werden benachrichtigt. Ein angegebenes Gerät ist gesperrt, bis es geprüft ist.</div>}
      {sp.fehler && <div className="rounded-lg bg-red-600/20 px-3 py-2 text-sm text-red-400">Bitte Gerät und Beschreibung angeben.</div>}
      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        <DamageForm key={sp.ok ?? ""} {...choices} job={job} from="app" />
      </div>
      {notices.length > 0 && (
        <div className="space-y-1">
          <h2 className="font-semibold">An mich gemeldet</h2>
          {notices.map((n) => <Row key={n.reportId} r={n.report} fresh={!n.seenAt} />)}
        </div>
      )}
      {mine.length > 0 && (
        <div className="space-y-1">
          <h2 className="font-semibold">Meine Meldungen</h2>
          {mine.map((r) => <Row key={r.id} r={r} />)}
        </div>
      )}
      {job && <Link href={`/app/projekt/${job}`} className="text-sm text-amber-400">← zurück zum Projekt</Link>}
    </div>
  );
}
