import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireArea } from "@/lib/gate";
import { categoryTree } from "@/lib/articles";
import { stockLevels } from "@/lib/stock";
import { deletePlaceholder, savePlaceholder, setStandsFor, usePlaceholderEverywhere } from "../../site-actions";
import { Card, L, NewTitle, Page, SaveButton } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Platzhalter-Geräte" };

export default async function PlaceholdersPage() {
  const { level } = await requireArea("material");
  const [placeholders, candidates, levels, tree] = await Promise.all([
    prisma.article.findMany({
      where: { placeholder: true, active: true, crewPositionId: null }, orderBy: [{ number: "asc" }, { name: "asc" }],
      include: {
        devices: { where: { active: true }, orderBy: { number: "asc" }, include: { rigItems: { include: { rig: { select: { name: true } } } }, addonItems: { include: { addon: { select: { name: true } } } }, templateItems: { include: { template: { select: { name: true } } } } } },
        rigItems: { include: { rig: { select: { name: true } } } }, addonItems: { include: { addon: { select: { name: true } } } }, templateItems: { include: { template: { select: { name: true } } } },
        _count: { select: { positions: true } },
      },
    }),
    prisma.article.findMany({ where: { active: true, placeholder: false, standsForId: null }, orderBy: [{ number: "asc" }, { name: "asc" }], select: { id: true, number: true, name: true } }),
    stockLevels(),
    categoryTree(),
  ]);
  const readOnly = level === "VIEW";
  type Uses = Pick<(typeof placeholders)[number], "rigItems" | "addonItems" | "templateItems">;
  const uses = (x: Uses) => [...x.rigItems.map((i) => `${i.quantity}× ${i.rig.name}`), ...x.addonItems.map((i) => `${i.quantity}× Add-on ${i.addon.name}`), ...x.templateItems.map((i) => `${i.quantity}× Vorlage ${i.template.name}`)];
  const fields = (p?: (typeof placeholders)[number]) => (
    <>
      <L label="Bezeichnung für den Kunden" className="sm:col-span-2"><input name="name" defaultValue={p?.name} placeholder="z. B. Kamera, PTZ-Kamera, Drohne" className="input" required /></L>
      <L label="Mietpreis / Tag (€), leer = Preis des Geräts"><input name="rentalPrice" defaultValue={p?.rentalPrice?.toString().replace(".", ",") ?? ""} className="input" /></L>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="customerVisible" defaultChecked={p?.customerVisible ?? true} className="size-4 accent-amber-500" />Kunde sieht ihn (Vorschlag für Anlagen)</label>
    </>
  );
  return (
    <Page title="Platzhalter-Geräte" intro="Ein Platzhalter steht für eine Geräteart, z. B. „Kamera“. Er gehört in Anlagen, Add-ons und Vorlagen. Der Kunde liest nur diese Bezeichnung. Sobald der Job ein Team hat, wird der Platzhalter mit den Geräten von dessen Lagerort besetzt. Platzhalter für Personen mit eigenem Material (z. B. Drohnenpilot) entstehen unter Einstellungen → Positionen." actions={<Link href="/backoffice/inventar/standorte" className="btn-ghost">Lagerorte & Verteilung</Link>}>
      {placeholders.map((p) => {
        const fixed = p.devices.flatMap((d) => uses(d).map((u) => `${d.name}: ${u}`));
        const used = uses(p);
        return (
          <Card key={p.id}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold"><span className="font-mono text-xs font-normal text-neutral-500">{p.number}</span> {p.name}</h2>
              <span className="text-xs text-neutral-400">{used.length ? `Steckt in: ${used.join(", ")}` : "Noch in keiner Anlage"}</span>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-neutral-400"><tr><th className="py-1">Mögliche Geräte</th>{levels.sites.map((s) => <th key={s.id} className="px-2 text-right">{s.name}</th>)}<th /></tr></thead>
                <tbody>
                  {p.devices.map((d) => (
                    <tr key={d.id} className="border-t border-neutral-800">
                      <td className="py-1.5"><Link href={`/backoffice/inventar/${d.id}`} className="hover:text-amber-300"><span className="font-mono text-xs text-neutral-500">{d.number}</span> {d.name}</Link>{!levels.isSpread(d.id) && <span className="ml-2 text-xs text-amber-300">noch keinem Lagerort zugewiesen</span>}</td>
                      {levels.sites.map((s) => { const n = levels.isSpread(d.id) ? levels.siteHave(d.id, s.id) : 0; return <td key={s.id} className={`px-2 text-right tabular-nums ${n ? "" : "text-neutral-600"}`}>{n || "–"}</td>; })}
                      <td className="text-right">{!readOnly && <form action={setStandsFor}><input type="hidden" name="articleId" value={d.id} /><button className="text-xs text-red-400">entfernen</button></form>}</td>
                    </tr>
                  ))}
                  {p.devices.length === 0 && <tr className="border-t border-neutral-800"><td colSpan={levels.sites.length + 2} className="py-2 text-neutral-500">Noch keine Geräte zugeordnet.</td></tr>}
                </tbody>
              </table>
            </div>
            {!readOnly && (
              <>
                <form action={setStandsFor} className="mt-3 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="placeholderId" value={p.id} />
                  <L label="Gerät hinzufügen" className="min-w-64 flex-1"><select name="articleId" className="input" required><option value="">wählen …</option>{candidates.map((c) => <option key={c.id} value={c.id}>{c.number ? `${c.number} · ` : ""}{c.name}</option>)}</select></L>
                  <SaveButton label="Hinzufügen" />
                </form>
                {fixed.length > 0 && (
                  <form action={usePlaceholderEverywhere} className="mt-3 rounded-lg border border-amber-800 bg-amber-500/5 p-3 text-sm">
                    <input type="hidden" name="id" value={p.id} />
                    <p>Hier ist noch ein festes Gerät eingetragen, das andere Teams nicht haben müssen: {fixed.join(", ")}</p>
                    <button className="btn-ghost mt-2 !py-1.5">Überall durch „{p.name}“ ersetzen</button>
                  </form>
                )}
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer text-xs text-neutral-400">bearbeiten</summary>
                  <form action={savePlaceholder} className="mt-2 grid items-end gap-3 sm:grid-cols-4"><input type="hidden" name="id" value={p.id} />{fields(p)}<div><SaveButton /></div></form>
                  {used.length || p._count.positions ? <p className="mt-2 text-xs text-neutral-500">Löschen geht erst, wenn der Platzhalter nirgends mehr verwendet wird{p._count.positions ? ` (noch in ${p._count.positions} Job-Positionen)` : ""}.</p> : <form action={deletePlaceholder} className="mt-2"><input type="hidden" name="id" value={p.id} /><button className="text-xs text-red-400">Platzhalter löschen</button></form>}
                </details>
              </>
            )}
          </Card>
        );
      })}
      {!readOnly && (
        <Card>
          <NewTitle>Neuer Platzhalter</NewTitle>
          <form action={savePlaceholder} className="grid items-end gap-3 sm:grid-cols-4">
            {fields()}
            <L label="Kategorie"><select name="categoryId" className="input"><option value="">–</option>{tree.flat.map((c) => <option key={c.id} value={c.id}>{c.path}</option>)}</select></L>
            <div><SaveButton label="Anlegen" /></div>
          </form>
        </Card>
      )}
    </Page>
  );
}
