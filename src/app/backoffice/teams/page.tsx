import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { saveTeam, deleteTeam } from "../personal/actions";
import { Card, L, NewTitle, Page, SaveButton } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Teams" };

export default async function TeamsPage() {
  await requireArea("personal");
  const [teams, people, sites] = await Promise.all([
    prisma.crewTeam.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { site: true, members: true, _count: { select: { bookings: true } } } }),
    prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" }, include: { positions: true } }),
    prisma.site.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
  ]);
  const Members = ({ selected }: { selected: Set<string> }) => (
    <div className="sm:col-span-4">
      <span className="mb-1 block text-xs text-neutral-400">Stammpersonal (wird im Job zuerst zum Anfragen vorgeschlagen)</span>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {people.map((p) => (
          <label key={p.id} className="flex items-center gap-1.5 text-sm">
            <input type="checkbox" name="members" value={p.id} defaultChecked={selected.has(p.id)} className="size-4 accent-amber-500" />
            {p.name}{p.positions.length > 0 && <span className="text-xs text-neutral-500">({p.positions.map((x) => x.name).join(", ")})</span>}
          </label>
        ))}
      </div>
    </div>
  );
  const fields = (t?: (typeof teams)[number]) => (
    <>
      <L label="Name"><input name="name" defaultValue={t?.name} className="input" required /></L>
      <L label="Lagerort"><select name="siteId" defaultValue={t?.siteId ?? ""} className="input"><option value="">– keiner –</option>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></L>
      <L label="Ort für die Karte (leer = Lagerort)"><input name="base" defaultValue={t?.base ?? ""} className="input" placeholder="z. B. Musterstadt" /></L>
      <L label="Farbe"><input type="color" name="color" defaultValue={t?.color ?? "#0ea5e9"} className="h-10 w-16 cursor-pointer rounded border border-neutral-700 bg-neutral-900" /></L>
      <L label="Reihenfolge"><input name="sortOrder" type="number" defaultValue={t?.sortOrder ?? 0} className="input" /></L>
      <L label="Notizen" className="sm:col-span-4"><input name="notes" defaultValue={t?.notes ?? ""} className="input" /></L>
    </>
  );
  return (
    <Page title="Kamerateams" intro="Interne Teams. Der Kunde sieht sie nie. Im Job wählst du aus, welches Team ihn übernimmt. Mit einem Lagerort wird der Job aus dem Bestand dort bestückt.">
      {teams.map((t) => (
        <Card key={t.id} muted={!t.active}>
          <details>
            <summary className="flex cursor-pointer items-center gap-2 font-semibold">
              <span className="inline-block size-3 rounded-full" style={{ background: t.color }} />
              {t.name}
              <span className="text-sm font-normal text-neutral-400">· {t.members.map((m) => m.name).join(", ") || "kein Stammpersonal"} · {t.site ? `Material: ${t.site.name}` : "ohne Lagerort"} · {t._count.bookings} Jobs</span>
            </summary>
            <form action={saveTeam} className="mt-3 grid gap-3 sm:grid-cols-4">
              <input type="hidden" name="id" value={t.id} />
              {fields(t)}
              <Members selected={new Set(t.members.map((m) => m.id))} />
              <div className="flex items-center gap-4 sm:col-span-4">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={t.active} className="size-4 accent-amber-500" />aktiv</label>
                <SaveButton />
              </div>
            </form>
            <form action={deleteTeam} className="mt-2"><input type="hidden" name="id" value={t.id} /><button className="text-sm text-red-400">Team löschen</button></form>
          </details>
        </Card>
      ))}
      <Card>
        <NewTitle>Neues Team</NewTitle>
        <form action={saveTeam} className="grid gap-3 sm:grid-cols-4">
          {fields()}
          <Members selected={new Set()} />
          <div><SaveButton label="Anlegen" /></div>
        </form>
      </Card>
    </Page>
  );
}
