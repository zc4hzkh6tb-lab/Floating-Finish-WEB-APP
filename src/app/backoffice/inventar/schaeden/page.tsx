import Link from "next/link";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { damageChoices, fmtWhen } from "@/lib/damage";
import { unitLabel } from "@/lib/scan";
import { DAMAGE_STATUS, eur } from "@/lib/labels";
import { deleteDamage, updateDamage } from "@/app/damage-actions";
import { DamageForm } from "@/components/DamageForm";
import { Card, Fold, L, Page, SaveButton } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Schäden & Reparaturen" };

export default async function DamagePage({ searchParams }: { searchParams: Promise<{ alle?: string; ok?: string; fehler?: string }> }) {
  const { user, level, perms } = await requireArea("material");
  const sp = await searchParams;
  const [reports, choices] = await Promise.all([
    prisma.damageReport.findMany({
      where: sp.alle ? {} : { status: { in: ["OFFEN", "REPARATUR"] } },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      include: { article: true, unit: true, booking: { select: { id: true, number: true, eventName: true } }, teams: { select: { name: true } }, notices: { orderBy: { createdAt: "asc" }, include: { user: { select: { name: true } } } } },
      take: 200,
    }),
damageChoices(user.id, { status: { notIn: ["ABGESAGT", "ABGERECHNET"] } }),
  ]);
  const costs = reports.reduce((n, r) => n + (r.cost ?? 0), 0);
  const ro = level === "VIEW";
  return (
    <Page
      title="Schäden & Reparaturen"
      intro="Meldungen aus der Team-App, vom Scannen bei der Rückgabe oder von hier. Ein gemeldetes Gerät ist gesperrt (defekt) und zählt nicht zum Bestand, bis es auf „erledigt“ steht."
      actions={<>{perms.einstellungen !== "NONE" && <Link href="/backoffice/einstellungen/schaeden" className="btn-ghost !py-1.5 text-sm">Wer bekommt Meldungen?</Link>}<Link href={sp.alle ? "?" : "?alle=1"} className="btn-ghost !py-1.5 text-sm">{sp.alle ? "Nur offene" : "Alle anzeigen"}</Link></>}
    >
      {sp.ok && <p className="rounded-lg bg-emerald-600/20 px-3 py-2 text-sm text-emerald-400">Meldung S-{sp.ok} angelegt.</p>}
      {sp.fehler && <p className="rounded-lg bg-red-600/20 px-3 py-2 text-sm text-red-400">Bitte Gerät und Beschreibung angeben.</p>}
      {reports.length === 0 && <p className="text-neutral-500">Keine {sp.alle ? "" : "offenen "}Schadensmeldungen.</p>}
      {reports.map((r) => (
        <div key={r.id} id={`s-${r.number}`} className="scroll-mt-20"><Card>
          <div className="flex flex-wrap gap-4">
            {r.photo && (
              <Link href={`/app/schaden/${r.id}`} className="shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={r.photo} alt="Schadensfoto" className="h-28 w-36 rounded-lg object-cover" />
              </Link>
            )}
            <div className="min-w-0 flex-1 space-y-1 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-neutral-500">S-{r.number}</span>
                <Link href={`/backoffice/inventar/${r.articleId}`} className="font-semibold hover:text-amber-400">{r.quantity > 1 ? `${r.quantity}× ` : ""}{r.article.name}</Link>
                {r.unit && <span className="rounded bg-neutral-800 px-1.5 text-xs">{unitLabel(r.unit)} · {r.unit.status.toLowerCase()}</span>}
                <span className={`rounded-full px-2 text-xs ${r.status === "OFFEN" ? "bg-red-600/30 text-red-300" : r.status === "REPARATUR" ? "bg-amber-500/30 text-amber-200" : "bg-neutral-800 text-neutral-400"}`}>{DAMAGE_STATUS[r.status]}</span>
              </div>
              <p className="whitespace-pre-line">{r.text}</p>
              {r.cause && <p className="whitespace-pre-line"><span className="text-neutral-500">Wie:</span> {r.cause}</p>}
              {(r.happenedAt || r.place) && <p><span className="text-neutral-500">Wann und wo:</span> {[r.happenedAt && `${fmtWhen(r.happenedAt)} Uhr`, r.place].filter(Boolean).join(", ")}</p>}
              <p className="text-xs text-neutral-500">
                Gemeldet {fmtWhen(r.createdAt)} · {r.reportedBy}{r.teams.length > 0 && ` · ${r.teams.map((t) => t.name).join(", ")}`}
                {r.booking && <> · <Link href={`/backoffice/anfragen/${r.booking.id}`} className="text-amber-400">Job #{r.booking.number} {r.booking.eventName}</Link></>}
              </p>
              {r.notices.length > 0 && <p className="text-xs text-neutral-500">Benachrichtigt: {r.notices.map((n) => `${n.user.name}${n.cc ? " (zusätzlich)" : ""}${n.seenAt ? " ✓ gesehen" : ""}`).join(", ")}</p>}
            </div>
          </div>
          {!ro && (
            <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-neutral-800 pt-3">
              <form action={updateDamage} className="flex flex-1 flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={r.id} />
                <L label="Status"><select name="status" defaultValue={r.status} className="input">{Object.entries(DAMAGE_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></L>
                <L label="Kosten €"><input name="cost" defaultValue={r.cost ?? ""} className="input !w-24" /></L>
                <L label="Ergebnis / Notiz" className="min-w-48 flex-1"><input name="resolution" defaultValue={r.resolution ?? ""} className="input" /></L>
                <SaveButton />
              </form>
              <form action={deleteDamage}><input type="hidden" name="id" value={r.id} /><button className="btn-ghost text-red-400">×</button></form>
            </div>
          )}
        </Card></div>
      ))}
      {costs > 0 && <p className="text-right text-sm text-neutral-400">Reparaturkosten (Auswahl): {eur(costs)}</p>}
      {!ro && (
        <Fold isNew title="Schaden erfassen" open={!!sp.fehler}>
          <DamageForm key={sp.ok ?? ""} {...choices} from="backoffice" />
        </Fold>
      )}
    </Page>
  );
}
