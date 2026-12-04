import { requireArea } from "@/lib/gate";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { STATUS_LABEL, fmtDay } from "@/lib/labels";
import { saveOrganizer } from "../actions";
import { Back, Card, L, Page, SaveButton } from "../../ui";

export const dynamic = "force-dynamic";

export default async function OrganizerPage({ params }: { params: Promise<{ id: string }> }) {
  await requireArea("kontakte");
  const { id } = await params;
  const [o, locations] = await Promise.all([
    prisma.organizer.findUnique({ where: { id }, include: { bookings: { orderBy: { createdAt: "desc" }, include: { days: { orderBy: { date: "asc" }, take: 1 } } } } }),
    prisma.location.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, city: true } }),
  ]);
  if (!o) notFound();
  const v = (x: string | null) => x ?? "";
  const loc = o.eventLocationId ? await prisma.location.findUnique({ where: { id: o.eventLocationId } }) : null;
  return (
    <Page title={o.name} intro={<Back href="/backoffice/veranstalter" label="Veranstalter" />}>
      <form action={saveOrganizer} className="space-y-4">
        <input type="hidden" name="id" value={o.id} />
        <input type="hidden" name="_hasActive" value="1" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Geschäftsdaten">
            <div className="grid gap-3 sm:grid-cols-2">
              <L label="Name / Verein" className="sm:col-span-2"><input name="name" defaultValue={o.name} className="input" required /></L>
              <L label="Kundennummer"><input name="customerNo" defaultValue={v(o.customerNo)} className="input" /></L>
              <L label="USt-IdNr."><input name="vatId" defaultValue={v(o.vatId)} className="input" /></L>
              <L label="Kundenrabatt %"><input name="discount" type="number" step="0.5" min="0" max="100" defaultValue={o.discount} className="input" title="Wird bei neuen Positionen in Jobs dieses Veranstalters als Rabatt vorgeschlagen" /></L>
              <L label="Ansprechpartner (Büro)"><input name="contactName" defaultValue={v(o.contactName)} className="input" /></L>
              <L label="Telefon"><input name="phone" defaultValue={v(o.phone)} className="input" /></L>
              <L label="E-Mail"><input name="email" defaultValue={v(o.email)} className="input" /></L>
              <L label="Website"><input name="website" defaultValue={v(o.website)} className="input" /></L>
              <L label="Straße" className="sm:col-span-2"><input name="street" defaultValue={v(o.street)} className="input" /></L>
              <L label="PLZ"><input name="zip" defaultValue={v(o.zip)} className="input" /></L>
              <L label="Ort"><input name="city" defaultValue={v(o.city)} className="input" /></L>
              <L label="Land"><input name="country" defaultValue={v(o.country)} className="input" /></L>
              <L label="Rechnungsempfänger (falls abweichend)"><input name="billingName" defaultValue={v(o.billingName)} className="input" /></L>
              <L label="Rechnungs-E-Mail"><input name="billingEmail" defaultValue={v(o.billingEmail)} className="input" /></L>
              <L label="Zahlungsziel"><input name="paymentTerms" defaultValue={v(o.paymentTerms)} placeholder="z. B. 14 Tage netto" className="input" /></L>
            </div>
          </Card>
          <Card title="Veranstaltungsdaten">
            <div className="grid gap-3 sm:grid-cols-2">
              <L label="Veranstaltung" className="sm:col-span-2"><input name="eventName" defaultValue={v(o.eventName)} placeholder="z. B. Trecker-Treck Musterdorf" className="input" /></L>
              <L label="Veranstaltungsort (Location)">
                <select name="eventLocationId" defaultValue={v(o.eventLocationId)} className="input">
                  <option value="">– keine –</option>
                  {locations.map((l) => <option key={l.id} value={l.id}>{l.name}{l.city ? ` (${l.city})` : ""}</option>)}
                </select>
              </L>
              <L label="Üblicher Termin"><input name="eventMonth" defaultValue={v(o.eventMonth)} placeholder="z. B. 2. Juniwochenende" className="input" /></L>
              <L label="Ansprechpartner vor Ort"><input name="eventContactName" defaultValue={v(o.eventContactName)} className="input" /></L>
              <L label="Telefon vor Ort"><input name="eventContactPhone" defaultValue={v(o.eventContactPhone)} className="input" /></L>
              <L label="Anfahrt, Zufahrt, Parken" className="sm:col-span-2"><textarea name="eventAccess" rows={2} defaultValue={v(o.eventAccess)} className="input" /></L>
              <L label="Notizen zur Veranstaltung" className="sm:col-span-2"><textarea name="eventNotes" rows={2} defaultValue={v(o.eventNotes)} className="input" /></L>
            </div>
            {loc && (
              <div className="mt-3 rounded-lg border border-neutral-800 p-3 text-xs text-neutral-400">
                <div className="font-semibold text-neutral-200">Location: {loc.name}</div>
                {[loc.street, [loc.zip, loc.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")}
                {loc.power && <div>Strom: {loc.power}</div>}
                {loc.internet && <div>Internet: {loc.internet}</div>}
                {loc.trackInfo && <div>Bahn: {loc.trackInfo}</div>}
                <Link href="/backoffice/daten/locations" className="text-amber-400">Location bearbeiten</Link>
              </div>
            )}
          </Card>
        </div>
        <Card title="Intern">
          <L label="Notizen"><textarea name="notes" rows={2} defaultValue={v(o.notes)} className="input" /></L>
          <div className="mt-3 flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={o.active} className="size-4 accent-amber-500" />aktiv</label>
            <SaveButton />
          </div>
        </Card>
      </form>
      <Card title={`Jobs (${o.bookings.length})`}>
        {o.bookings.length === 0 && <p className="text-sm text-neutral-500">Noch keine Anfragen zugeordnet.</p>}
        <ul className="space-y-1 text-sm">
          {o.bookings.map((b) => (
            <li key={b.id}><Link href={`/backoffice/anfragen/${b.id}`} className="text-amber-400">#{b.number} {b.eventName}</Link> · {b.days[0] ? fmtDay(b.days[0].date) : "–"} · <span className="text-neutral-400">{STATUS_LABEL[b.status]}</span></li>
          ))}
        </ul>
      </Card>
    </Page>
  );
}
