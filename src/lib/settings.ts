import { prisma } from "./db";

// Einstellungen mit Beispielwerten. Alles im Backoffice unter „Einstellungen“ änderbar.
export const SETTINGS = {
  firma_name: { label: "Firmenname", def: "Floating Finish", long: false },
  firma_adresse: { label: "Adresse (für Angebote)", def: "Musterstraße 1\n12345 Musterstadt", long: true },
  firma_kontakt: { label: "Kontakt (für Angebote)", def: "info@example.com · +49 000 000000", long: false },
  firma_bank: { label: "Bankverbindung / Fußzeile", def: "Beispielbank · IBAN DE00 0000 0000 0000 0000 00", long: false },
  mwst: { label: "Mehrwertsteuer in %", def: "19", long: false },
  angebot_gueltig_tage: { label: "Angebot gültig (Tage)", def: "30", long: false },
  angebot_einleitung: { label: "Angebot: Einleitung", def: "vielen Dank für Ihre Anfrage. Gerne bieten wir Ihnen den Livestream Ihrer Veranstaltung wie folgt an:", long: true },
  angebot_schluss: { label: "Angebot: Schlusstext", def: "Wir freuen uns auf die Zusammenarbeit. Bei Fragen melden Sie sich gerne jederzeit.", long: true },
  lager_adresse: { label: "Lager-Adresse (Start für Fahrtzeiten, leer = Firmenadresse)", def: "", long: false },
  puffer_vor_aufbau: { label: "Puffer vor Aufbau in Minuten (Laden, Pause)", def: "60", long: false },
  miet_staffel: { label: "Mietstaffel in % je Tag (Tag 1, Tag 2, …; der letzte Wert gilt für alle weiteren Tage)", def: "100,50,50,40", long: false },
  rabatt_freigabe: { label: "Rabatt über … % braucht Freigabe durch Admin", def: "20", long: false },
  wiedervorlage_tage: { label: "Wiedervorlage: Angebot nachfassen nach … Tagen (0 = aus)", def: "7", long: false },
  mail_anfrage_text: { label: "E-Mail: Bestätigung nach einer Anfrage (darunter steht, was angefragt wurde; leer = keine Mail)", def: "vielen Dank für deine Anfrage. Sie ist bei uns angekommen und wir melden uns mit einem Angebot. Diese Mail ist noch keine Auftragsbestätigung.\n\nDas hast du angefragt:", long: true },
  mail_bestaetigt_text: { label: "E-Mail: nach der verbindlichen Bestätigung eines Angebots (leer = keine Mail)", def: "vielen Dank für Ihren Auftrag. Sie haben unser Angebot verbindlich bestätigt. Über den Link können Sie die bestätigte Mappe jederzeit ansehen und als PDF speichern.", long: true },
  mail_signatur: { label: "E-Mail: Signatur unter jeder Mail aus dem System", def: "Mit freundlichen Grüßen\nFloating Finish", long: true },
  rechnung_zahlungsziel: { label: "Rechnung: Zahlungsziel (Tage)", def: "14", long: false },
  rechnung_text: { label: "Rechnung: Einleitung", def: "für unsere Leistungen bei der oben genannten Veranstaltung erlauben wir uns, wie folgt zu berechnen:", long: true },
  briefpapier_url: { label: "Briefpapier: Bild-URL (optional, A4-Hintergrund für alle Dokumente)", def: "", long: false },
} as const;
/** Diese beiden Werte sind nur noch die Startwerte der Dokumenten-Gestaltung und werden dort gepflegt. */
export const MOVED_TO_DOCS: SettingKey[] = ["rechnung_text", "briefpapier_url"];
export type SettingKey = keyof typeof SETTINGS;

export async function getSettings(): Promise<Record<SettingKey, string>> {
  const rows = await prisma.setting.findMany();
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return Object.fromEntries(Object.entries(SETTINGS).map(([k, v]) => [k, map[k] ?? v.def])) as Record<SettingKey, string>;
}
