import { planArea, requireArea } from "@/lib/gate";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import PlanEditor, { type PlanData } from "@/components/PlanEditor";
import Link from "next/link";
import { copyPlanAsTemplate, deletePlan, planToPositions, savePlanData, savePlanMeta } from "../actions";
import { categoryTree } from "@/lib/articles";
import { Back, Card, L, Page, SaveButton } from "../../ui";

export const dynamic = "force-dynamic";

export default async function PlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireArea(await planArea(id));
  const [plan, symbols, bookings, sets, tree, arts] = await Promise.all([
    prisma.plan.findUnique({ where: { id }, include: { booking: { select: { teamId: true } } } }),
    prisma.planSymbol.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.bookingRequest.findMany({ orderBy: { createdAt: "desc" }, take: 100, select: { id: true, number: true, eventName: true } }),
    prisma.planSymbolSet.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { symbols: { select: { id: true } } } }),
    categoryTree(),
    prisma.article.findMany({ where: { active: true }, orderBy: { number: "asc" }, select: { id: true, number: true, name: true, categoryId: true } }),
  ]);
  const articles = arts.map((a) => ({ id: a.id, number: a.number, name: a.name, path: (a.categoryId && tree.byId.get(a.categoryId)?.path) || "" }));
  if (!plan) notFound();
  async function save(d: PlanData) {
    "use server";
    await savePlanData(id, d);
  }
  return (
    <Page
      title={plan.name}
      actions={
        <div className="flex flex-wrap gap-2 print:hidden">
          <Link href={`/backoffice/plaene/${plan.id}/liste?art=kabel`} target="_blank" className="btn-ghost !py-1.5 text-sm">Kabelliste</Link>
          <Link href={`/backoffice/plaene/${plan.id}/liste?art=abschnitte`} target="_blank" className="btn-ghost !py-1.5 text-sm">Packliste je Abschnitt</Link>
          {plan.bookingId && <form action={planToPositions}><input type="hidden" name="id" value={plan.id} /><button className="btn-ghost !py-1.5 text-sm" title="Geräte und Kabel aus dem Plan als Positionen in den Job übernehmen">→ In Positionen übernehmen</button></form>}
        </div>
      }
      intro={<Back href={plan.bookingId ? `/backoffice/anfragen/${plan.bookingId}?tab=plaene` : "/backoffice/plaene"} label={plan.bookingId ? "Zurück zum Job" : "Plan-Vorlagen"} />}>
      <PlanEditor
        symbols={symbols}
        sets={sets.map((x) => ({ id: x.id, name: x.name, teamId: x.teamId, symbolIds: x.symbols.map((y) => y.id) }))}
        defaultSetId={sets.find((x) => x.teamId && x.teamId === plan.booking?.teamId)?.id ?? null}
        initial={plan.data as PlanData}
        onSave={save}
        articles={articles}
      />
      <div className="print:hidden"><Card>
        <form action={savePlanMeta} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="id" value={plan.id} />
          <L label="Name" className="min-w-48 flex-1"><input name="name" defaultValue={plan.name} className="input" /></L>
          <L label="Anfrage">
            <select name="bookingId" defaultValue={plan.bookingId ?? ""} className="input">
              <option value="">– keine (Vorlage) –</option>
              {bookings.map((b) => <option key={b.id} value={b.id}>#{b.number} {b.eventName}</option>)}
            </select>
          </L>
          <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="visibleToTeam" defaultChecked={plan.visibleToTeam} className="size-4 accent-amber-500" />Team sieht den Plan</label>
          <SaveButton />
        </form>
      </Card></div>
      <div className="print:hidden"><Card>
        <form action={copyPlanAsTemplate} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="id" value={plan.id} />
          <L label={plan.bookingId ? "Als Vorlage speichern (Kopie ohne Job)" : "Vorlage duplizieren"} className="min-w-48 flex-1"><input name="name" placeholder={`Vorlage ${plan.name}`} className="input" /></L>
          <button className="btn-ghost">Kopie anlegen</button>
        </form>
      </Card></div>
      <form action={deletePlan} className="print:hidden"><input type="hidden" name="id" value={plan.id} /><button className="btn-ghost !border-red-900 text-red-400">Plan löschen</button></form>
    </Page>
  );
}
