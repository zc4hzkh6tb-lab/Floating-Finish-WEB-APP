// Werbung buchen: Auswahllisten und Prüfung, genutzt von Werbeseite (/werbung), Werbungstool (/werbetool) und Server
import { z } from "zod";

export const AD_PLACES: Record<string, string> = { LIVESTREAM: "Livestream", VORORT: "Vor Ort", ONLINE: "Online" };
export const AD_SCENES: Record<string, string> = { logo: "Logo oben rechts", klasse: "Bauchbinde", karte: "Sponsorentafel", sprecher: "Sprecher", led: "LED-Wand", web: "Homepage" };
export const AD_MEDIA: Record<string, string> = { BILD: "Standbild oder Logo", VIDEO: "Video", TEXT: "Gesprochener Text" };
export const AD_OFTEN: Record<string, string> = { EINMAL: "Einmal am Tag", MEHRMALS: "Mehrmals am Tag", PAUSEN: "In jeder Pause", OFFEN: "Beratet mich" };
export const AD_WHEN: Record<string, string> = { TERMINE: "Bei bestimmten Veranstaltungen", ZEITRAUM: "In einem Zeitraum", SAISON: "Die ganze Saison", OFFEN: "Noch offen" };
export const AD_MATERIAL: Record<string, string> = { FERTIG: "Ist fertig", TEILWEISE: "Teilweise vorhanden", FEHLT: "Muss noch erstellt werden" };
export const AD_STATUS: Record<string, { label: string; style: string }> = {
  NEU: { label: "Neu", style: "bg-sky-500/15 text-sky-300 ring-sky-500/40" },
  KLAERUNG: { label: "In Klärung", style: "bg-violet-500/15 text-violet-300 ring-violet-500/40" },
  ANGEBOT: { label: "Angebot gemacht", style: "bg-amber-500/15 text-amber-300 ring-amber-500/40" },
  GEBUCHT: { label: "Gebucht", style: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/40" },
  ERLEDIGT: { label: "Erledigt", style: "bg-neutral-500/15 text-neutral-300 ring-neutral-500/40" },
  ABGESAGT: { label: "Abgesagt", style: "bg-red-500/15 text-red-300 ring-red-500/40" },
};
/** Diese Anfragen brauchen nichts mehr und stehen in der Liste nicht unter „Offen“. */
export const AD_CLOSED = ["GEBUCHT", "ERLEDIGT", "ABGESAGT"];

export type AdSlotView = { id: string; name: string; text: string; place: string; scene: string; image: string | null; unit: string; priceFrom: number | null; media: string[]; maxSeconds: number | null; askOften: boolean };
export type AdEvent = { id: string; name: string; place: string; date: string; endDate: string | null; series: string; color: string };
/** Gewählte Fläche mit den Angaben des Kunden, so wie sie bei der Anfrage hieß. */
export type AdPick = { id: string; name: string; unit: string; priceFrom: number | null; maxSeconds: number | null; media: string; seconds: number | null; often: string | null; note: string };

export const adPrice = (p: { priceFrom: number | null }) =>
  p.priceFrom == null ? "Preis auf Anfrage" : `ab ${p.priceFrom.toLocaleString("de-DE", { minimumFractionDigits: p.priceFrom % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;

/** Preis mit Einheit, z. B. „ab 150 € je Veranstaltungstag“. */
export const adPriceLine = (p: { priceFrom: number | null; unit: string }) => [adPrice(p), p.unit].filter(Boolean).join(p.priceFrom == null ? ", " : " ");

const date = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
export const adDates = (from: string | null, to: string | null) => [from, to !== from ? to : null].filter((x): x is string => !!x).map(date).join(" bis ");

/** Eine Zeile je Fläche: was läuft, wie lang, wie oft. */
export const pickDetails = (p: AdPick) => [AD_MEDIA[p.media], p.seconds ? `${p.seconds} Sekunden` : p.media === "VIDEO" ? "Länge noch offen" : null, p.often && AD_OFTEN[p.often]].filter(Boolean).join(", ");
export const tooLong = (p: Pick<AdPick, "media" | "seconds" | "maxSeconds">) => p.media === "VIDEO" && !!p.seconds && !!p.maxSeconds && p.seconds > p.maxSeconds;

const text = (max: number) => z.string().trim().max(max, `Bitte höchstens ${max} Zeichen je Feld`);
const oneOf = (o: Record<string, string>, msg: string) => z.string().refine((v) => Object.hasOwn(o, v), msg);
const day = z.string().refine((s) => s === "" || (/^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))), "Bitte ein gültiges Datum angeben");

export const adSchema = z.object({
  slots: z.array(z.object({ id: text(60), media: z.string(), seconds: z.number().int().min(1).max(3600).nullable(), often: oneOf(AD_OFTEN, "Bitte angeben, wie oft").nullable(), note: text(300) })).min(1, "Bitte mindestens eine Werbefläche auswählen").max(50),
  whenMode: oneOf(AD_WHEN, "Bitte angeben, wann die Werbung laufen soll"),
  eventIds: z.array(text(60)).max(200),
  dateFrom: day,
  dateTo: day,
  content: text(2000).min(1, "Bitte kurz beschreiben, was gezeigt werden soll"),
  material: oneOf(AD_MATERIAL, "Bitte angeben, ob das Material schon fertig ist"),
  materialUrl: text(500),
  company: text(200).min(1, "Bitte die Firma angeben"),
  contactName: text(200).min(1, "Bitte einen Ansprechpartner angeben"),
  email: text(200).email("Bitte eine gültige E-Mail angeben"),
  phone: text(60),
  website: text(300),
  budget: text(200),
  message: text(3000),
});
export type AdInput = z.infer<typeof adSchema>;
