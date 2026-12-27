import { notFound } from "next/navigation";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { fundingFor, nextDay } from "@/lib/funding";
import { loadFunding } from "@/lib/fundingDb";
import { CONTACT_AREAS } from "@/lib/labels";
import { deleteSeries, saveSeries } from "../../../actions";
import { deleteSeriesContact, saveSeriesChecks, saveSeriesContact, saveSeriesFunding } from "../../../funding-actions";
import { Back, Card, Check, DeleteButton, L, NewTitle, Page, SaveButton } from "../../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Serie" };

const num = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));

export default async function SeriePage({ params }: { params: Promise<{ id: string }> }) {
  await requireArea("buchungstool");
  const { id } = await params;
  const [s, c] = await Promise.all([prisma.series.findUnique({ where: { id }, include: { contacts: { orderBy: { createdAt: "asc" } } } }), loadFunding()]);
  if (!s) notFound();
  const v = c.series[s.code];
  const works = Object.keys(c.packages).some((p) => fundingFor(c, p, [[s.code]]).total > 0);
  const order = Object.keys(CONTACT_AREAS);
  const contacts = [...s.contacts].sort((a, b) => order.indexOf(a.area) - order.indexOf(b.area));
  const contactFields = (k?: (typeof contacts)[number]) => (
    <>
      <L label="Zuständig für"><select name="area" defaultValue={k?.area ?? "FINANZEN"} className="input">{Object.entries(CONTACT_AREAS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></L>
      <L label="Name"><input name="name" defaultValue={k?.name} className="input" required /></L>
      <L label="E-Mail"><input name="email" type="email" defaultValue={k?.email ?? ""} className="input" /></L>
      <L label="Telefon"><input name="phone" type="tel" defaultValue={k?.phone ?? ""} className="input" /></L>
      <L label="Notiz" className="sm:col-span-2 lg:col-span-4"><input name="note" defaultValue={k?.note ?? ""} className="input" placeholder="z. B. Subvention nach der Veranstaltung per Mail abrufen" /></L>
    </>
  );
  return (
    <Page title={s.name} intro={<Back href="/backoffice/stammdaten/serien" label="Alle Serien" />}>
      <Card title="Grunddaten">
        <form action={saveSeries} key={JSON.stringify([s.name, s.color, s.note, s.sortOrder, s.active])} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="id" value={s.id} />
          <L label={`Name (${s.code})`} className="min-w-48 flex-1"><input name="name" defaultValue={s.name} className="input" /></L>
          <L label="Farbe"><input type="color" name="color" defaultValue={s.color} className="h-10 w-16 cursor-pointer rounded border border-neutral-700 bg-neutral-900" /></L>
          <L label="Interner Hinweis" className="min-w-48 flex-1"><input name="note" defaultValue={s.note ?? ""} className="input" /></L>
          <L label="Reihenfolge"><input name="sortOrder" type="number" defaultValue={s.sortOrder} className="input w-24" /></L>
          <div className="pb-2"><Check name="active" label="aktiv" defaultChecked={s.active} /></div>
          <SaveButton />
        </form>
      </Card>
      <Card title="Zuschuss und Vorgaben">
        <form action={saveSeriesFunding} key={JSON.stringify(v)} className="space-y-4">
          <input type="hidden" name="id" value={s.id} />
          <div className="grid gap-3 sm:grid-cols-3">
            <L label="Verband, wie ihn der Kunde liest"><input name="funder" defaultValue={s.funder ?? ""} placeholder={s.code} className="input" /></L>
            <L label="Vorgaben, die der Kunde bei dieser Serie liest (leer = kein Hinweis)" className="sm:col-span-3"><textarea name="rules" rows={3} maxLength={2000} defaultValue={v.rules} placeholder={`z. B. Während des Streams werden ${s.code}-Grafiken eingeblendet.`} className="input" /></L>
          </div>
          <Check name="funds" label="Der Verband gibt einen Zuschuss" defaultChecked={v.funds} />
          {v.funds && !works && <p className="text-sm text-amber-300">Noch ohne Wirkung: Es fehlt ein Betrag für den ersten Tag, oder unter „Alle Serien“ ist noch kein Paket dieser Größe zugeordnet.</p>}
          {c.sizes.map((z) => (
            <div key={z.id} className="grid items-end gap-3 sm:grid-cols-3">
              <span className="text-sm text-neutral-300 sm:pb-2">{z.name}</span>
              <L label="Erster Tag (€ netto)"><input name={`first_${z.id}`} inputMode="decimal" defaultValue={num(v.amounts[z.id].first)} className="input" /></L>
              <L label="Jeder weitere Tag (€ netto, leer = Hälfte)"><input name={`next_${z.id}`} inputMode="decimal" defaultValue={num(v.amounts[z.id].next)} placeholder={v.amounts[z.id].first ? num(nextDay(v.amounts[z.id])) : ""} className="input" /></L>
            </div>
          ))}
          <p className="text-xs text-neutral-500">Den Zuschuss zahlt der Verband direkt an euch, der Kunde zahlt entsprechend weniger. Der erste Tag zählt je Serie: Fährt freitags eine andere Serie und samstags {s.name}, gilt am Samstag der Betrag für den ersten Tag.</p>
          <SaveButton />
        </form>
      </Card>
      <Card title="Kontrolle im Job (nur intern)">
        <form action={saveSeriesChecks} key={JSON.stringify([s.minCameras, s.minSpeakers, s.checkItems])} className="space-y-4">
          <input type="hidden" name="id" value={s.id} />
          <p className="text-sm text-neutral-400">Der Job vergleicht diese Vorgaben mit der Planung und zeigt oben an, was fehlt. Fahren mehrere Serien, werden die Vorgaben aller Serien geprüft.</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <L label="Mindestens so viele Kameras (leer = egal)"><input name="minCameras" type="number" min={0} max={99} defaultValue={s.minCameras ?? ""} className="input" /></L>
            <L label="Mindestens so viele Sprecher (leer = egal)"><input name="minSpeakers" type="number" min={0} max={99} defaultValue={s.minSpeakers ?? ""} className="input" /></L>
            <L label="Punkte zum Abhaken, einer je Zeile" className="sm:col-span-3"><textarea name="checkItems" rows={4} defaultValue={s.checkItems.join("\n")} placeholder={`z. B. ${s.code}-Grafiken im Overlay eingebaut`} className="input" /></L>
          </div>
          <SaveButton />
        </form>
      </Card>
      <Card title="Ansprechpartner (nur intern)">
        <div className="space-y-4">
          {contacts.map((k) => (
            <div key={k.id} className="border-b border-neutral-800 pb-4">
              <form action={saveSeriesContact} key={JSON.stringify(k)} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <input type="hidden" name="id" value={k.id} /><input type="hidden" name="seriesId" value={s.id} />
                {contactFields(k)}
                <div><SaveButton /></div>
              </form>
              <div className="mt-2 flex justify-end"><DeleteButton action={deleteSeriesContact} id={k.id} /></div>
            </div>
          ))}
          <form action={saveSeriesContact} key={`neu${contacts.length}`} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2 lg:col-span-4"><NewTitle>Neuer Ansprechpartner</NewTitle></div>
            <input type="hidden" name="seriesId" value={s.id} />
            {contactFields()}
            <div><SaveButton label="Hinzufügen" /></div>
          </form>
        </div>
      </Card>
      <div className="flex flex-wrap items-center justify-end gap-3 text-xs text-neutral-500">In Anfragen genutzte Serien werden beim Löschen nur deaktiviert.<DeleteButton action={deleteSeries} id={s.id} label="Serie löschen" /></div>
    </Page>
  );
}
