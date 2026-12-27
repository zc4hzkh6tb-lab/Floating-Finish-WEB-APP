import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { deleteLedSize, saveLedSize } from "../../actions";
import { Check, DeleteButton, Fold, L, Page, SaveButton } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "LED-Größen" };

export default async function LedPage() {
  await requireArea("buchungstool");
  const items = await prisma.ledSize.findMany({ orderBy: [{ sortOrder: "asc" }, { label: "asc" }] });
  return (
    <Page title="LED-Größen" intro="Größen, die der Kunde auf der LED-Wand-Seite auswählen kann. Strom und Ballast gelten je Wand und werden dem Kunden angezeigt, sobald er die Größe wählt. Leer = „nennen wir im Angebot“.">
      <Fold isNew title="Neue Größe">
        <form action={saveLedSize} className="flex flex-wrap items-end gap-3">
          <L label="Größe" className="min-w-40 flex-1"><input name="label" className="input" placeholder="z. B. 4 × 2,5 m" required /></L>
          <L label="Strom je Wand" className="min-w-48 flex-1"><input name="power" className="input" placeholder="z. B. 1 × CEE 16 A" /></L>
          <L label="Ballast je Wand" className="min-w-48 flex-1"><input name="ballast" className="input" placeholder="z. B. 800 kg" /></L>
          <L label="Reihenfolge"><input name="sortOrder" type="number" defaultValue={items.length} className="input w-24" /></L>
          <SaveButton label="Hinzufügen" />
        </form>
      </Fold>
      {items.map((c) => (
        <Fold key={c.id} muted={!c.active} title={c.label} meta={[c.power, c.ballast, c.active ? null : "inaktiv"].filter(Boolean).join(" · ")}>
          <div className="flex flex-wrap items-end gap-3">
            <form action={saveLedSize} className="flex flex-1 flex-wrap items-end gap-3">
              <input type="hidden" name="id" value={c.id} />
              <L label="Größe" className="min-w-40 flex-1"><input name="label" defaultValue={c.label} className="input" /></L>
              <L label="Strom je Wand" className="min-w-48 flex-1"><input name="power" defaultValue={c.power ?? ""} className="input" placeholder="z. B. 1 × CEE 16 A" /></L>
              <L label="Ballast je Wand" className="min-w-48 flex-1"><input name="ballast" defaultValue={c.ballast ?? ""} className="input" placeholder="z. B. 800 kg" /></L>
              <L label="Reihenfolge"><input name="sortOrder" type="number" defaultValue={c.sortOrder} className="input w-24" /></L>
              <div className="pb-2"><Check name="active" label="aktiv" defaultChecked={c.active} /></div>
              <SaveButton />
            </form>
            <DeleteButton action={deleteLedSize} id={c.id} />
          </div>
        </Fold>
      ))}
    </Page>
  );
}
