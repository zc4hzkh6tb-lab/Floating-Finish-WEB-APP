import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireArea } from "@/lib/gate";
import { Card, L, NewTitle, Page, SaveButton } from "../ui";
import { createEventTemplate } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Event-Vorlagen" };

export default async function EventTemplatesPage() {
  await requireArea("plaene");
  const [templates, rigs] = await Promise.all([
    prisma.eventTemplate.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { package: true, _count: { select: { addons: true, times: true, items: true, checklists: true, plans: true } } } }),
    prisma.rig.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  const groups = [
    ...rigs.map((r) => ({ id: r.id, name: r.name, active: r.active, list: templates.filter((t) => t.rigId === r.id) })),
    { id: "", name: "Ohne feste Anlage", active: false, list: templates.filter((t) => !t.rigId) },
  ].filter((g) => g.active || g.list.length);
  return (
    <Page title="Event-Vorlagen" intro="Fertige Zusammenstellungen je Anlage: Paket, Add-ons, Zeiten, Zusatzmaterial, Checklisten und Pläne. Im Job wählst du die passende Vorlage unter „Allgemein“ aus, bei einer neuen Anfrage direkt im Formular.">
      {groups.map((g) => (
        <section key={g.id}>
          <h2 className="mb-2 text-lg font-semibold">{g.name}</h2>
          {g.list.length === 0 && <p className="text-sm text-neutral-500">Noch keine Vorlage für diese Anlage.</p>}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {g.list.map((t) => (
              <Link key={t.id} href={`/backoffice/vorlagen/${t.id}`} className={`rounded-xl border border-neutral-700 p-4 hover:border-amber-500 ${t.active ? "" : "opacity-50"}`}>
                <div className="font-semibold">{t.name}{t.active ? "" : " (inaktiv)"}</div>
                <div className="text-sm text-neutral-400">{t.package ? `Paket ${t.package.name}` : "ohne Paket"}</div>
                <div className="mt-1 text-xs text-neutral-500">
                  {[[t._count.addons, "Add-ons"], [t._count.times, "Zeiten"], [t._count.items, "Zusatzartikel"], [t._count.checklists, "Checklisten"], [t._count.plans, "Pläne"]].filter(([n]) => n).map(([n, l]) => `${n} ${l}`).join(" · ") || "noch leer"}
                </div>
              </Link>
            ))}
          </div>
        </section>
      ))}
      <Card>
        <NewTitle>Neue Event-Vorlage</NewTitle>
        <form action={createEventTemplate} className="flex flex-wrap items-end gap-3">
          <L label="Name" className="min-w-64 flex-1"><input name="name" className="input" placeholder="z. B. DTTO-Wochenende" required /></L>
          <L label="Für Anlage" className="min-w-48"><select name="rigId" className="input"><option value="">ohne feste Anlage</option>{rigs.filter((r) => r.active).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></L>
          <SaveButton label="Anlegen" />
        </form>
      </Card>
    </Page>
  );
}
