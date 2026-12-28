import { requireArea } from "@/lib/gate";
import { saveSettings } from "../system-actions";
import { MOVED_TO_DOCS, SETTINGS, getSettings, type SettingKey } from "@/lib/settings";
import { Card, L, Page, SaveButton } from "../ui";
import { mailConfigured } from "@/lib/mail";
import { pushEnabled } from "@/lib/push";

export const dynamic = "force-dynamic";
export const metadata = { title: "Einstellungen" };

export default async function SettingsPage() {
  await requireArea("einstellungen");
  const s = await getSettings();
  return (
    <Page title="Einstellungen" intro={<>Firmendaten und Texte für Angebote, Rechnungen und E-Mails. Die Texte der Buchungsseite stehen unter <a href="/backoffice/stammdaten/texte" className="text-amber-400 hover:underline">Buchungstexte</a>, Briefpapier und Texte der Dokumente unter <a href="/backoffice/einstellungen/dokumente" className="text-amber-400 hover:underline">Gestaltung</a>.</>}>
      <Card>
        <form action={saveSettings} className="grid gap-3 sm:grid-cols-2">
          {(Object.keys(SETTINGS) as SettingKey[]).filter((k) => !MOVED_TO_DOCS.includes(k)).map((k) => (
            <L key={k} label={SETTINGS[k].label} className={SETTINGS[k].long ? "sm:col-span-2" : ""}>
              {SETTINGS[k].long ? <textarea name={k} defaultValue={s[k]} rows={3} className="input" /> : <input name={k} defaultValue={s[k]} className="input" />}
            </L>
          ))}
          <div><SaveButton /></div>
        </form>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">Dienste (Umgebungsvariablen in Vercel)</h2>
        <ul className="space-y-1 text-sm">
          {[
            ["E-Mail-Versand", mailConfigured(), "SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM (optional MAIL_BCC)"],
            ["Push-Benachrichtigungen", pushEnabled(), "NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY"],
            ["Tägliche Erinnerung an Wiedervorlagen", !!process.env.CRON_SECRET, "CRON_SECRET (beliebiger langer Zufallswert)"],
          ].map(([l, ok, v]) => (
            <li key={String(l)} className="flex flex-wrap justify-between gap-2"><span>{ok ? "✅" : "⚪"} {l}</span><span className="text-xs text-neutral-500">{ok ? "eingerichtet" : `fehlt: ${v}`}</span></li>
          ))}
        </ul>
      </Card>
    </Page>
  );
}
