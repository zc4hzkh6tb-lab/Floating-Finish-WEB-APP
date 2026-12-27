import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { deleteVehicle, saveVehicle } from "../vehicle-actions";
import { Fold, L, Page, SaveButton } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fahrzeuge" };

export default async function VehiclesPage() {
  const { level } = await requireArea("material");
  const licenses = await prisma.licenseClass.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } });
  const list = await prisma.vehicle.findMany({ orderBy: [{ active: "desc" }, { sortOrder: "asc" }, { name: "asc" }], include: { _count: { select: { jobs: true } } } });
  const ro = level === "VIEW";
  const fields = (v?: (typeof list)[number]) => (
    <>
      <L label="Name"><input name="name" defaultValue={v?.name} required className="input" placeholder="z. B. Sprinter 1" /></L>
      <L label="Kennzeichen"><input name="plate" defaultValue={v?.plate ?? ""} className="input" /></L>
      <L label="Zuladung kg"><input name="payloadKg" type="number" defaultValue={v?.payloadKg ?? ""} className="input" /></L>
      <L label="Laderaum m³"><input name="volumeM3" type="number" step="0.1" defaultValue={v?.volumeM3 ?? ""} className="input" /></L>
      <L label="Benötigter Führerschein"><select name="licenseId" defaultValue={v?.licenseId ?? ""} className="input"><option value="">keine Vorgabe</option>{licenses.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></L>
      <L label="Notiz"><input name="notes" defaultValue={v?.notes ?? ""} className="input" /></L>
    </>
  );
  return (
    <Page title="Fahrzeuge" intro="Transporter und Anhänger. Im Job unter „Personal“ einplanen; das System prüft Doppelbelegung und ob Gewicht und Volumen der Packliste passen. Der benötigte Führerschein bestimmt, wer als Fahrer vorgeschlagen wird.">
      {list.map((v) => (
        <Fold key={v.id} muted={!v.active} title={v.name} meta={v.active ? undefined : "inaktiv"}>
          <div className="flex flex-wrap items-end gap-2">
            <form action={saveVehicle} className="grid flex-1 gap-2 sm:grid-cols-4">
              <input type="hidden" name="id" value={v.id} />
              {fields(v)}
              <div className="flex items-end gap-2">
                <label className="flex items-center gap-1 pb-2 text-xs"><input type="checkbox" name="active" defaultChecked={v.active} className="accent-amber-500" />aktiv</label>
                {!ro && <SaveButton />}
              </div>
            </form>
            {!ro && v._count.jobs === 0 && <form action={deleteVehicle}><input type="hidden" name="id" value={v.id} /><button className="btn-ghost text-red-400">×</button></form>}
          </div>
        </Fold>
      ))}
      {!ro && (
        <Fold isNew title="Fahrzeug anlegen">
          <form action={saveVehicle} className="grid gap-2 sm:grid-cols-4">{fields()}<div className="flex items-end"><SaveButton label="Anlegen" /></div></form>
        </Fold>
      )}
    </Page>
  );
}
