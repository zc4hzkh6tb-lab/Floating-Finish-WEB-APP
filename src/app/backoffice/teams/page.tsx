import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireBackoffice } from "@/lib/auth";
import { Card, L, NewTitle, Page, SaveButton } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Teams" };

async function saveTeam(f: FormData) {
  "use server";
  await requireBackoffice();
  const id = String(f.get("id") ?? "");
  const data = {
    name: String(f.get("name") ?? "").trim(),
    color: String(f.get("color") || "#0ea5e9"),
    base: String(f.get("base") ?? "").trim() || null,
    notes: String(f.get("notes") ?? "").trim() || null,
    sortOrder: parseInt(String(f.get("sortOrder") ?? "0"), 10) || 0,
  };
  if (!data.name) return;
  const members = f.getAll("members").map((m) => ({ id: String(m) }));
  if (id) await prisma.crewTeam.update({ where: { id }, data: { ...data, active: f.get("active") === "on", members: { set: members } } });
  else await prisma.crewTeam.create({ data: { ...data, members: { connect: members } } }).catch(() => null);
  revalidatePath("/backoffice/teams");
}
async function deleteTeam(f: FormData) {
  "use server";
  await requireBackoffice();
  await prisma.crewTeam.delete({ where: { id: String(f.get("id")) } });
  revalidatePath("/backoffice/teams");
}

export default async function TeamsPage() {
  const [teams, people] = await Promise.all([
    prisma.crewTeam.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { members: true, _count: { select: { bookings: true } } } }),
    prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" }, include: { positions: true } }),
  ]);
  const Members = ({ selected }: { selected: Set<string> }) => (
    <div className="sm:col-span-4">
      <span className="mb-1 block text-xs text-neutral-400">Mitglieder</span>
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
      <L label="Standort / Basis"><input name="base" defaultValue={t?.base ?? ""} className="input" placeholder="z. B. Musterstadt" /></L>
      <L label="Farbe"><input type="color" name="color" defaultValue={t?.color ?? "#0ea5e9"} className="h-10 w-16 cursor-pointer rounded border border-neutral-700 bg-neutral-900" /></L>
      <L label="Reihenfolge"><input name="sortOrder" type="number" defaultValue={t?.sortOrder ?? 0} className="input" /></L>
      <L label="Notizen" className="sm:col-span-4"><input name="notes" defaultValue={t?.notes ?? ""} className="input" /></L>
    </>
  );
  return (
    <Page title="Kamerateams" intro="Interne Teams. Der Kunde sieht sie nie. Im Job wählst du aus, welches Team ihn übernimmt.">
      {teams.map((t) => (
        <Card key={t.id} muted={!t.active}>
          <details>
            <summary className="flex cursor-pointer items-center gap-2 font-semibold">
              <span className="inline-block size-3 rounded-full" style={{ background: t.color }} />
              {t.name}
              <span className="text-sm font-normal text-neutral-400">· {t.members.map((m) => m.name).join(", ") || "keine Mitglieder"} · {t.base ?? "ohne Standort"} · {t._count.bookings} Jobs</span>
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
