import { saveAdSettings } from "@/app/backoffice/ad-actions";
import { Card, Check, L, SaveButton } from "@/app/backoffice/ui";
import { loadAdSettings } from "@/lib/adsDb";
import { requireArea } from "@/lib/gate";
import { mailConfigured } from "@/lib/mail";
import { ToolPage, type Search } from "../ui";

export default async function SettingsPage({ searchParams }: { searchParams: Search }) {
  await requireArea("werbung");
  const [s, params] = await Promise.all([loadAdSettings(), searchParams]);
  return (
    <ToolPage title="Einstellungen" params={params}>
      <form action={saveAdSettings} key={JSON.stringify(s)} className="space-y-4">
        <Card title="Sichtbarkeit">
          <Check name="werbung_online" label="Werbeseite für alle freischalten" defaultChecked={!!s.werbung_online} />
          <p className="mt-2 text-sm text-neutral-400">Adresse der Seite: <span className="text-neutral-200">/werbung</span>. Ohne Haken sehen sie nur angemeldete Leute mit Zugang zum Werbungstool.</p>
        </Card>
        <Card title="Texte der Werbeseite">
          <div className="space-y-3">
            <L label="Überschrift"><input name="werbung_titel" required defaultValue={s.werbung_titel} className="input" /></L>
            <L label="Einleitung"><textarea name="werbung_text" rows={4} defaultValue={s.werbung_text} className="input" /></L>
            <L label="Text nach dem Absenden (steht auch in der Bestätigungsmail)"><textarea name="werbung_danke" rows={3} defaultValue={s.werbung_danke} className="input" /></L>
          </div>
        </Card>
        <Card title="Benachrichtigung">
          <L label="Neue Anfragen zusätzlich per Mail an (leer = keine Mail)"><input name="werbung_mail" defaultValue={s.werbung_mail} className="input" /></L>
          {!mailConfigured() && <p className="mt-2 text-sm text-amber-300">Der E-Mail-Versand ist auf dem Server noch nicht eingerichtet. Bis dahin gehen keine Mails raus, auch keine Bestätigung an den Kunden.</p>}
        </Card>
        <SaveButton />
      </form>
    </ToolPage>
  );
}
