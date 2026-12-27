import { requireArea } from "@/lib/gate";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { daysUntil, intervalLabel } from "@/lib/maintenance";
import { doneMaintenance } from "../../lager-actions";
import { Page } from "../../ui";
import { RowLink } from "../../RowLink";

export const dynamic = "force-dynamic";
export const metadata = { title: "Prüfungen" };

export default async function MaintenancePage({ searchParams }: { searchParams: Promise<{ alle?: string }> }) {
  await requireArea("material");
  const { alle } = await searchParams;
  const tasks = await prisma.maintenanceTask.findMany({
    where: { active: true, article: { active: true }, ...(alle ? {} : { nextDue: { lte: new Date(Date.now() + 30 * 86_400_000) } }) },
    orderBy: { nextDue: "asc" },
    include: { article: true, unit: true },
  });
  return (
    <Page
      title="Prüfungen & Wartung"
      intro="Wiederkehrende Aufgaben am Material. Anlegen beim Artikel unter „Prüfungen & Wartung“. „Erledigt“ setzt den nächsten Termin auf heute plus Intervall."
      actions={<Link href={alle ? "?" : "?alle=1"} className="btn-ghost !py-1.5 text-sm">{alle ? "Nur nächste 30 Tage" : "Alle anzeigen"}</Link>}
    >
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="ff-cards w-full text-left text-sm">
          <thead className="bg-neutral-900 text-xs text-neutral-400">
            <tr><th className="p-3">Fällig</th><th className="p-3">Artikel</th><th className="p-3">Aufgabe</th><th className="p-3">Intervall</th><th className="p-3">Zuletzt</th><th className="p-3" /></tr>
          </thead>
          <tbody>
            {tasks.map((t) => {
              const d = daysUntil(t.nextDue);
              return (
                <RowLink key={t.id} href={`/backoffice/inventar/${t.articleId}#pruefungen`} className={`border-t border-neutral-800 ${d < 0 ? "bg-red-950/30" : ""}`}>
                  <td className="whitespace-nowrap p-3"><span className={d < 0 ? "font-semibold text-red-300" : d <= 7 ? "font-semibold text-amber-300" : ""}>{t.nextDue.toLocaleDateString("de-DE", { timeZone: "UTC" })}</span><div className="text-xs text-neutral-500">{d < 0 ? `${-d} Tage überfällig` : d === 0 ? "heute" : `in ${d} Tagen`}</div></td>
                  <td className="ff-main p-3"><span className="font-mono text-xs text-neutral-500">{t.article.number}</span> {t.article.name}{t.unit && <div className="text-xs text-neutral-500">{t.unit.inventoryNo ?? t.unit.serial}</div>}</td>
                  <td className="p-3">{t.name}{t.notes && <div className="text-xs text-neutral-500">{t.notes}</div>}</td>
                  <td className="p-3 text-neutral-400">{intervalLabel(t.intervalDays)}</td>
                  <td className="p-3 text-xs text-neutral-400">{t.lastDone ? `${t.lastDone.toLocaleDateString("de-DE")} · ${t.lastBy}` : "–"}</td>
                  <td className="p-3"><form action={doneMaintenance}><input type="hidden" name="id" value={t.id} /><button className="btn-primary !py-1 text-xs">✓ Erledigt</button></form></td>
                </RowLink>
              );
            })}
            {tasks.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-neutral-500">Nichts fällig.</td></tr>}
          </tbody>
        </table>
      </div>
    </Page>
  );
}
