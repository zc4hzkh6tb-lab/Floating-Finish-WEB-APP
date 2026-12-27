import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { MAX_SUMMARY, type PartKey } from "@/lib/folder";
import { buildFolder, loadFolderConfig } from "@/lib/folderDb";
import { requireArea } from "@/lib/gate";
import { mailConfigured } from "@/lib/mail";
import { NEED_AREAS } from "@/lib/needs";
import { siteOrigin } from "@/lib/project";
import { SETTINGS } from "@/lib/settings";
import { addSuggestedNeeds, deleteNeed, saveFolder, saveNeed, setCustomerPlans } from "../../../folder-actions";
import { shareOffer } from "../../../job-actions";
import { Back, Card, L, Page, SaveButton } from "../../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Auftraggebermappe" };

export default async function FolderPage({ params }: { params: Promise<{ id: string }> }) {
  await requireArea("angebote");
  const { id } = await params;
  const o = await prisma.offer.findUnique({ where: { id }, include: { booking: { include: { needs: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }, plans: { orderBy: { createdAt: "asc" } } } } } });
  if (!o) notFound();
  const [f, c, origin] = await Promise.all([buildFolder(id), loadFolderConfig(), siteOrigin()]);
  const b = o.booking;
  const doc = `/backoffice/angebote/${o.id}/mappe/druck`;
  const hid = <><input type="hidden" name="offerId" value={o.id} /><input type="hidden" name="bookingId" value={b.id} /></>;
  const shown = new Set(f!.parts.map((p) => p.key));
  const empty: Partial<Record<PartKey, string>> = { beistellung: "noch nichts eingetragen", material: "kein sichtbares Material im Job", plan: "kein Plan freigegeben", led: "keine LED-Wand von uns" };
  const job = `/backoffice/anfragen/${b.id}`;
  const todo: [string, string, string][] = [];
  if (!b.needs.length) todo.push(["Es ist noch nicht eingetragen, was der Auftraggeber stellt.", "#beistellung", "Eintragen"]);
  const open = b.needs.filter((n) => n.area === "STROM" && !n.amount);
  if (open.length) todo.push([`Beim Strom fehlt die Leistung (${open.map((n) => n.name).join(", ")}). Der Kunde liest „wird noch abgestimmt“.`, "#beistellung", "Ergänzen"]);
  if (b.plans.length && !b.plans.some((p) => p.visibleToCustomer)) todo.push(["Noch kein Plan für den Kunden freigegeben.", "#plaene", "Freigeben"]);
  if (!b.plans.length) todo.push(["Der Job hat noch keinen Aufbauplan.", `${job}?tab=plaene`, "Plan anlegen"]);
  if (f!.led?.rows.some(([, v]) => v === "wird noch abgestimmt")) todo.push(["Bei der LED-Größe fehlen Strom oder Ballast.", "/backoffice/stammdaten/led-groessen", "LED-Größen öffnen"]);
  if (f!.company.address === SETTINGS.firma_adresse.def) todo.push(["In den Firmendaten steht noch die Musteradresse.", "/backoffice/einstellungen", "Firmendaten öffnen"]);
  if (!mailConfigured()) todo.push(["Der E-Mail-Versand ist noch nicht eingerichtet. PDF und Link lassen sich trotzdem von Hand verschicken.", "/backoffice/einstellungen", "Stand ansehen"]);

  return (
    <Page
      title={`Auftraggebermappe zu A-${o.number}`}
      intro={<Back href={`/backoffice/angebote/${o.id}`} label={`Angebot A-${o.number}, ${b.eventName}`} />}
      actions={<Link href={doc} target="_blank" className="btn-primary !py-2">Mappe ansehen, PDF und Mail</Link>}
    >
      {o.status === "ANGENOMMEN" && o.accepted && (
        <Card>
          <p className="text-sm">✓ Verbindlich bestätigt am {o.acceptedAt?.toLocaleString("de-DE", { timeZone: "Europe/Berlin" })} von <b>{o.acceptedBy}</b>. Der bestätigte Stand ist gespeichert, Änderungen hier ändern ihn nicht mehr.</p>
          <p className="mt-1 break-all text-xs text-neutral-500">Prüfsumme {o.acceptedHash}</p>
          <Link href={`${doc}?stand=aktuell`} target="_blank" className="mt-1 inline-block text-sm text-amber-400 hover:underline">Aktuellen Stand zum Vergleich ansehen</Link>
        </Card>
      )}
      {o.status !== "ANGENOMMEN" && (
        <Card title="Vor dem Verschicken">
          {todo.length ? <ul className="space-y-1 text-sm">{todo.map(([t, href, l]) => <li key={t}>• {t} <a href={href} className="text-amber-400 hover:underline">{l}</a></li>)}</ul> : <p className="text-sm text-emerald-300">✓ Alles eingetragen.</p>}
          <div className="mt-3 border-t border-neutral-800 pt-3 text-sm">
            {o.publicToken ? <>Kunden-Link: <a href={`/angebot/${o.publicToken}`} target="_blank" className="break-all font-mono text-xs text-amber-400">{origin}/angebot/{o.publicToken}</a></> : <form action={shareOffer}>{hid}<button className="btn-primary !py-1.5">Kunden-Link erzeugen</button><span className="ml-3 text-neutral-400">Das Angebot gilt dann als versendet und kann bestätigt werden.</span></form>}
          </div>
        </Card>
      )}

      <Card title="Erste Seite und Inhalt">
        <form action={saveFolder} className="space-y-4">
          {hid}
          <L label={`Kurztext, höchstens ${MAX_SUMMARY} Zeichen (leer = automatisch aus Paket und Add-ons)`}><textarea name="summary" rows={4} maxLength={MAX_SUMMARY} defaultValue={o.summary ?? ""} placeholder={f!.summary} className="input" /></L>
          <div className="space-y-1">
            {c.parts.map((p) => {
              const off = p.key !== "angebot" && !p.on;
              return (
                <div key={p.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <label className="flex min-w-64 items-center gap-2"><input type="checkbox" name="part" value={p.key} disabled={off || p.key === "angebot"} defaultChecked={p.key === "angebot" || (!off && !o.folderHidden.includes(p.key))} className="size-4 accent-amber-500" />{p.title}</label>
                  {shown.has(p.key) ? <Link href={`${doc}?teil=${p.key}`} target="_blank" className="text-amber-400 hover:underline">Einzeln öffnen</Link> : <span className="text-neutral-500">{off ? "in den Einstellungen ausgeschaltet" : o.folderHidden.includes(p.key) ? "ausgeblendet" : empty[p.key]}</span>}
                </div>
              );
            })}
          </div>
          <SaveButton />
        </form>
      </Card>

      <div id="beistellung" className="scroll-mt-16"><Card title="Das stellt der Auftraggeber">
        <div className="space-y-2">
          {b.needs.map((n) => (
            <div key={n.id} className="flex flex-wrap items-end gap-2">
              <form action={saveNeed} className="flex flex-1 flex-wrap items-end gap-2">{hid}<input type="hidden" name="needId" value={n.id} /><NeedFields n={n} /><SaveButton /></form>
              <form action={deleteNeed}>{hid}<input type="hidden" name="needId" value={n.id} /><button aria-label={`${n.name} entfernen`} className="btn-ghost text-red-400">×</button></form>
            </div>
          ))}
          <form action={saveNeed} className="flex flex-wrap items-end gap-2 border-t border-neutral-800 pt-3">{hid}<NeedFields /><SaveButton label="Hinzufügen" /></form>
        </div>
        <form action={addSuggestedNeeds} className="mt-3 flex flex-wrap items-center gap-3 text-sm">{hid}<button className="btn-ghost">Fehlende aus den Vorlagen übernehmen</button><Link href="/backoffice/daten/beistellungen" className="text-amber-400 hover:underline">Vorlagen bearbeiten</Link></form>
      </Card></div>

      <div id="plaene" className="scroll-mt-16"><Card title="Pläne für den Kunden">
        {b.plans.length === 0 ? <p className="text-sm text-neutral-400">Der Job hat noch keinen Plan. <Link href={`${job}?tab=plaene`} className="text-amber-400 hover:underline">Plan anlegen</Link></p> : (
          <form action={setCustomerPlans} className="space-y-2 text-sm">
            {hid}
            {b.plans.map((p) => <div key={p.id} className="flex flex-wrap items-center gap-3"><label className="flex min-w-64 items-center gap-2"><input type="checkbox" name="plan" value={p.id} defaultChecked={p.visibleToCustomer} className="size-4 accent-amber-500" />{p.name}</label><Link href={`/backoffice/plaene/${p.id}`} className="text-amber-400 hover:underline">Bearbeiten</Link></div>)}
            <p className="text-neutral-500">Der Kunde sieht die Zeichnung und die Anschlüsse, aber keine Gerätelisten und keine ausgeblendeten Ebenen.</p>
            <SaveButton />
          </form>
        )}
      </Card></div>
      <p className="text-sm text-neutral-500">Titel, Reihenfolge, Bilder und den Text zur Bestätigung änderst du für alle Mappen unter <Link href="/backoffice/einstellungen/mappe" className="text-amber-400 hover:underline">Dokumente & Mappe</Link>.</p>
      <datalist id="orte">{["am Regieplatz", "an der LED-Wand", "am Start", "am Ziel"].map((x) => <option key={x} value={x} />)}</datalist>
    </Page>
  );
}

function NeedFields({ n }: { n?: { area: string; name: string; amount: string | null; place: string | null } }) {
  return (
    <>
      <L label="Bereich" className="w-40"><select name="area" defaultValue={n?.area ?? "STROM"} className="input">{Object.entries(NEED_AREAS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
      <L label="Was wird gebraucht?" className="min-w-56 flex-1"><input name="name" required defaultValue={n?.name} className="input" /></L>
      <L label="Menge / Leistung" className="w-44"><input name="amount" defaultValue={n?.amount ?? ""} placeholder="z. B. 1 × CEE 16 A" className="input" /></L>
      <L label="Wo?" className="w-44"><input name="place" list="orte" defaultValue={n?.place ?? ""} className="input" /></L>
    </>
  );
}
