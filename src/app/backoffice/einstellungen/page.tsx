import { requireArea } from "@/lib/gate";
import { saveSettings } from "../system-actions";
import { SETTINGS, getSettings, type SettingKey } from "@/lib/settings";
import { Card, L, Page, SaveButton } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Einstellungen" };

export default async function SettingsPage() {
  await requireArea("einstellungen");
  const s = await getSettings();
  return (
    <Page title="Einstellungen" intro="Firmendaten für Angebote und Texte, die in der Buchung erscheinen.">
      <Card>
        <form action={saveSettings} className="grid gap-3 sm:grid-cols-2">
          {(Object.keys(SETTINGS) as SettingKey[]).map((k) => (
            <L key={k} label={SETTINGS[k].label} className={SETTINGS[k].long ? "sm:col-span-2" : ""}>
              {SETTINGS[k].long ? <textarea name={k} defaultValue={s[k]} rows={3} className="input" /> : <input name={k} defaultValue={s[k]} className="input" />}
            </L>
          ))}
          <div><SaveButton /></div>
        </form>
      </Card>
    </Page>
  );
}
