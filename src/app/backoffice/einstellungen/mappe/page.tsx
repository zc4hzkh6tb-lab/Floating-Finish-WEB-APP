import Link from "next/link";
import { prisma } from "@/lib/db";
import { imageUrl } from "@/lib/design";
import { FOLDER_PARTS, MAX_SUMMARY } from "@/lib/folder";
import { loadFolderConfig } from "@/lib/folderDb";
import { requireArea } from "@/lib/gate";
import { getSettings } from "@/lib/settings";
import { saveFolderConfig } from "../../folder-actions";
import { Card, Check, L, Page, SaveButton } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dokumente & Mappe" };

export default async function FolderSettings() {
  await requireArea("einstellungen");
  const [c, s, images] = await Promise.all([loadFolderConfig(), getSettings(), prisma.siteImage.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, name: true } })]);
  const paper = s.briefpapier_url;
  return (
    <Page title="Dokumente & Mappe" intro={<>Gilt für alle Auftraggebermappen. Logo, Farbe und Bilder kommen aus der <Link href="/backoffice/gestaltung" className="text-amber-400 hover:underline">Gestaltung</Link>.</>}>
      <form action={saveFolderConfig} key={JSON.stringify([c, paper])} className="space-y-4">
        <Card title="Erste Seite">
          <div className="grid gap-3 sm:grid-cols-2">
            <L label="Name der Mappe"><input name="title" defaultValue={c.title} className="input" /></L>
            <L label="Titelbild">
              <select name="cover" defaultValue={c.cover} className="input"><option value="gestaltung">Titelbild der Startseite</option><option value="">kein Bild</option>{images.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>
            </L>
            <L label={`Kurztext, höchstens ${MAX_SUMMARY} Zeichen. Platzhalter: {veranstaltung}, {ort}, {termin}, {veranstalter}, {paket}, {paketbeschreibung}, {addons}`} className="sm:col-span-2"><textarea name="summary" rows={3} maxLength={MAX_SUMMARY} defaultValue={c.summary} className="input" /></L>
          </div>
        </Card>
        <Card title="Teile und Reihenfolge">
          <div className="space-y-3">
            {c.parts.map((p, i) => (
              <div key={p.key} className="flex flex-wrap items-end gap-3">
                <L label="Platz" className="w-20"><input name={`pos_${p.key}`} type="number" min={1} defaultValue={i + 1} className="input" /></L>
                <L label={FOLDER_PARTS[p.key].help} className="min-w-64 flex-1"><input name={`title_${p.key}`} defaultValue={p.title} className="input" /></L>
                <div className="pb-2">{p.key === "angebot" ? <span className="text-sm text-neutral-500">immer dabei</span> : <Check name={`on_${p.key}`} label="zeigen" defaultChecked={p.on} />}</div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm text-neutral-500">Die Bestätigung steht direkt unter „{FOLDER_PARTS.beistellung.title}“, wenn dieser Teil an erster Stelle steht, sonst auf der ersten Seite.</p>
        </Card>
        <Card title="Verbindliche Bestätigung">
          <p className="mb-3 rounded-lg border border-amber-700 bg-amber-950/30 p-3 text-sm">Bitte rechtlich prüfen lassen: Dieser Text ist ein Vorschlag und keine Rechtsberatung. Auch AGB und Stornobedingungen sind hier noch nicht eingebunden.</p>
          <div className="grid gap-3">
            <L label="Überschrift"><input name="confirmTitle" defaultValue={c.confirmTitle} className="input" /></L>
            <L label="Text über dem Knopf. Platzhalter: {angebot}, {summe}"><textarea name="confirmText" rows={4} defaultValue={c.confirmText} className="input" /></L>
          </div>
        </Card>
        <Card title="Logo und Briefpapier">
          <div className="space-y-3">
            <Check name="showLogo" label="Logo auf der ersten Seite der Mappe" defaultChecked={c.showLogo} />
            <Check name="logoOnDocuments" label="Logo im Briefkopf der übrigen Dokumente (Angebot, Rechnung, Lieferschein …)" defaultChecked={c.logoOnDocuments} />
            <Check name="letterhead" label="Briefpapier auch im PDF der Mappe" defaultChecked={c.letterhead} />
            <L label="Briefpapier (A4 im Hochformat, für alle Dokumente)" className="max-w-md">
              <select name="briefpapier" defaultValue={paper && !images.some((i) => imageUrl(i.id) === paper) ? "behalten" : paper} className="input">
                <option value="">kein Briefpapier</option>
                {paper && !images.some((i) => imageUrl(i.id) === paper) && <option value="behalten">eingetragene Bild-Adresse behalten</option>}
                {images.map((i) => <option key={i.id} value={imageUrl(i.id)}>{i.name}</option>)}
              </select>
            </L>
          </div>
        </Card>
        <SaveButton />
      </form>
    </Page>
  );
}
