import Link from "next/link";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { PHYSICAL } from "@/lib/stock";
import { DAMAGE_STATUS, eur } from "@/lib/labels";
import { deleteDamage, reportDamage, updateDamage } from "@/app/damage-actions";
import { PhotoInput } from "@/components/PhotoInput";
import { Card, L, Page, SaveButton } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Schäden & Reparaturen" };

export default async function DamagePage({ searchParams }: { searchParams: Promise<{ alle?: string; ok?: string }> }) {
  const { level } = await requireArea("material");
  const sp = await searchParams;
  const [reports, articles] = await Promise.all([
    prisma.damageReport.findMany({
      where: sp.alle ? {} : { status: { in: ["OFFEN", "REPARATUR"] } },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      include: { article: true, unit: true, booking: { select: { id: true, number: true, eventName: true } } },
      take: 200,
    }),
    prisma.article.findMany({ where: { active: true, ...PHYSICAL }, orderBy: { name: "asc" }, select: { id: true, name: true, number: true } }),
  ]);
  const costs = reports.reduce((n, r) => n + (r.cost ?? 0), 0);
  const ro = level === "VIEW";
  return (
    <Page
      title="Schäden & Reparaturen"
      intro="Meldungen aus der Team-App, vom Scannen bei der Rückgabe oder von hier. Ein gemeldetes Gerät ist gesperrt (defekt) und zählt nicht zum Bestand, bis es auf „erledigt“ steht."
      actions={<Link href={sp.alle ? "?" : "?alle=1"} className="btn-ghost !py-1.5 text-sm">{sp.alle ? "Nur offene" : "Alle anzeigen"}</Link>}
    >
      {sp.ok && <p className="rounded-lg bg-emerald-600/20 px-3 py-2 text-sm text-emerald-400">Meldung S-{sp.ok} angelegt.</p>}
      {reports.length === 0 && <p className="text-neutral-500">Keine {sp.alle ? "" : "offenen "}Schadensmeldungen.</p>}
      {reports.map((r) => (
        <Card key={r.id}>
          <div className="flex flex-wrap gap-4">
            {r.photo && (
              <a href={r.photo} target="_blank" className="shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={r.photo} alt="Schadensfoto" className="h-28 w-36 rounded-lg object-cover" />
              </a>
            )}
            <div className="min-w-0 flex-1 space-y-1 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-neutral-500">S-{r.number}</span>
                <Link href={`/backoffice/inventar/${r.articleId}`} className="font-semibold hover:text-amber-400">{r.article.name}</Link>
                {r.unit && <span className="rounded bg-neutral-800 px-1.5 text-xs">{r.unit.inventoryNo ?? r.unit.serial ?? "Gerät"} · {r.unit.status.toLowerCase()}</span>}
                <span className={`rounded-full px-2 text-xs ${r.status === "OFFEN" ? "bg-red-600/30 text-red-300" : r.status === "REPARATUR" ? "bg-amber-500/30 text-amber-200" : "bg-neutral-800 text-neutral-400"}`}>{DAMAGE_STATUS[r.status]}</span>
              </div>
              <p className="whitespace-pre-line">{r.text}</p>
              <p className="text-xs text-neutral-500">
                {r.createdAt.toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })} · {r.reportedBy}
                {r.booking && <> · <Link href={`/backoffice/anfragen/${r.booking.id}`} className="text-amber-400">Job #{r.booking.number} {r.booking.eventName}</Link></>}
              </p>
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
        </Card>
      ))}
      {costs > 0 && <p className="text-right text-sm text-neutral-400">Reparaturkosten (Auswahl): {eur(costs)}</p>}
      {!ro && (
        <Card title="Schaden erfassen">
          <form action={reportDamage} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="back" value="/backoffice/inventar/schaeden" />
            <L label="Gerät (Code, Inventar- oder Seriennummer)"><input name="code" className="input" /></L>
            <L label="oder Artikel"><select name="articleId" className="input"><option value="">–</option>{articles.map((a) => <option key={a.id} value={a.id}>{a.number ? `${a.number} · ` : ""}{a.name}</option>)}</select></L>
            <L label="Beschreibung" className="sm:col-span-2"><textarea name="text" rows={2} required className="input" /></L>
            <PhotoInput />
            <div className="flex items-end justify-end"><SaveButton label="Erfassen" /></div>
          </form>
        </Card>
      )}
    </Page>
  );
}
