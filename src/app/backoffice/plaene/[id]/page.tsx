import { planArea, requireArea } from "@/lib/gate";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import PlanEditor, { type PlanData } from "@/components/PlanEditor";
import { deletePlan, savePlanData, savePlanMeta } from "../actions";
import { Back, Card, L, Page, SaveButton } from "../../ui";

export const dynamic = "force-dynamic";

export default async function PlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireArea(await planArea(id));
  const [plan, symbols, bookings, sets] = await Promise.all([
    prisma.plan.findUnique({ where: { id }, include: { booking: { select: { teamId: true } } } }),
    prisma.planSymbol.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.bookingRequest.findMany({ orderBy: { createdAt: "desc" }, take: 100, select: { id: true, number: true, eventName: true } }),
    prisma.planSymbolSet.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { symbols: { select: { id: true } } } }),
  ]);
  if (!plan) notFound();
  async function save(d: PlanData) {
    "use server";
    await savePlanData(id, d);
  }
  return (
    <Page title={plan.name} intro={<Back href={plan.bookingId ? `/backoffice/anfragen/${plan.bookingId}?tab=plaene` : "/backoffice/plaene"} label={plan.bookingId ? "Zurück zum Job" : "Plan-Vorlagen"} />}>
      <PlanEditor
        symbols={symbols}
        sets={sets.map((x) => ({ id: x.id, name: x.name, teamId: x.teamId, symbolIds: x.symbols.map((y) => y.id) }))}
        defaultSetId={sets.find((x) => x.teamId && x.teamId === plan.booking?.teamId)?.id ?? null}
        initial={plan.data as PlanData}
        onSave={save}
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
      <form action={deletePlan} className="print:hidden"><input type="hidden" name="id" value={plan.id} /><button className="btn-ghost !border-red-900 text-red-400">Plan löschen</button></form>
    </Page>
  );
}
