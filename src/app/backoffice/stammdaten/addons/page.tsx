import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { ADDON_GROUP } from "@/lib/labels";
import { deleteAddon, deleteCategory, saveAddon, saveCategory } from "../../actions";
import { Check, DeleteButton, Fold, L, Page, SaveButton } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add-ons" };

export default async function AddonsPage() {
  await requireArea("buchungstool");
  const categories = await prisma.addonCategory.findMany({
    orderBy: { sortOrder: "asc" },
    include: { addons: { orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { inPackages: { include: { package: true } }, notWithRigs: { include: { rig: true } } } } },
  });
  const catSelect = (selected?: string) => (
    <select name="categoryId" defaultValue={selected} className="input">
      {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  );
  return (
    <Page title="Add-ons" intro="Zusatzleistungen, die der Kunde pro VA-Tag dazubuchen kann. Jede Kategorie gehört zu einem Bereich der Buchung (Kameraperspektiven, Add-ons, Sonstiges, LED-Wand). Der Richtpreis wird dem Kunden angezeigt, der interne Preis fließt ins Angebot. Material je Add-on pflegst du unter Anlagen, welches Add-on mit welcher Anlage geht unter „Add-ons je Anlage“.">
      <Fold isNew title="Neues Add-on">
        <form action={saveAddon} className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto]">
          <L label="Name"><input name="name" className="input" required /></L>
          <L label="Kategorie">{catSelect()}</L>
          <L label="Richtpreis"><input name="priceHint" className="input" placeholder="z. B. ab 300 € / Tag" /></L>
          <div className="flex items-end"><SaveButton label="Hinzufügen" /></div>
        </form>
      </Fold>

      {categories.map((cat) => (
        <section key={cat.id} className="space-y-3 pt-4">
          <details>
            <summary className="flex cursor-pointer items-baseline gap-3"><h2 className="text-lg font-semibold">{cat.name}</h2><span className="text-xs text-neutral-500">{cat.addons.length} Add-ons · Kategorie bearbeiten</span></summary>
            <div className="mt-2 flex flex-wrap items-end gap-3">
              <form action={saveCategory} className="flex flex-1 flex-wrap items-end gap-3">
                <input type="hidden" name="id" value={cat.id} />
                <L label="Kategorie" className="min-w-48 flex-1"><input name="name" defaultValue={cat.name} className="input font-semibold" /></L>
                <L label="Reihenfolge"><input name="sortOrder" type="number" defaultValue={cat.sortOrder} className="input w-24" /></L>
                <L label="Bereich in der Buchung"><select name="group" defaultValue={cat.group} className="input">{Object.entries(ADDON_GROUP).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
                <SaveButton />
              </form>
              {cat.addons.length === 0 && <DeleteButton action={deleteCategory} id={cat.id} />}
            </div>
          </details>
          {cat.addons.map((a) => (
            <Fold key={a.id} muted={!a.active} title={a.name} meta={[a.priceHint, a.inPackages.length ? `in ${a.inPackages.map((p) => p.package.name).join(", ")}` : null, a.active ? null : "inaktiv"].filter(Boolean).join(" · ")}>
              <form action={saveAddon} className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_90px]">
                <input type="hidden" name="id" value={a.id} />
                <L label="Name"><input name="name" defaultValue={a.name} className="input" /></L>
                <L label="Kategorie">{catSelect(a.categoryId)}</L>
                <L label="Richtpreis"><input name="priceHint" defaultValue={a.priceHint ?? ""} className="input" placeholder="Preis folgt" /></L>
                <L label="Reihenf."><input name="sortOrder" type="number" defaultValue={a.sortOrder} className="input" /></L>
                <L label="Beschreibung (optional)" className="sm:col-span-2"><input name="description" defaultValue={a.description ?? ""} className="input" /></L>
                <L label="Interner Preis / Tag (€)"><input name="price" type="number" step="0.01" defaultValue={a.price ?? ""} className="input" /></L>
                <div className="flex flex-wrap items-center gap-4">
                  <Check name="active" label="aktiv" defaultChecked={a.active} />
                  <Check name="isLedWall" label="Löst LED-Seite aus" defaultChecked={a.isLedWall} />
                  <SaveButton />
                </div>
                {a.inPackages.length > 0 && <p className="text-xs text-emerald-400 sm:col-span-4">Enthalten in: {a.inPackages.map((p) => p.package.name).join(", ")}</p>}
                {a.notWithRigs.length > 0 && <p className="text-xs text-red-400 sm:col-span-4">Geht nicht mit: {a.notWithRigs.map((x) => x.rig.name).join(", ")}</p>}
              </form>
              <div className="mt-2 flex justify-end"><DeleteButton action={deleteAddon} id={a.id} /></div>
            </Fold>
          ))}
        </section>
      ))}

      <Fold isNew title="Neue Kategorie">
        <form action={saveCategory} className="flex flex-wrap items-end gap-3">
          <L label="Name" className="min-w-48 flex-1"><input name="name" className="input" required /></L>
          <L label="Reihenfolge"><input name="sortOrder" type="number" defaultValue={categories.length} className="input w-24" /></L>
          <L label="Bereich in der Buchung"><select name="group" defaultValue={"ADDON"} className="input">{Object.entries(ADDON_GROUP).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
          <SaveButton label="Hinzufügen" />
        </form>
      </Fold>
    </Page>
  );
}
