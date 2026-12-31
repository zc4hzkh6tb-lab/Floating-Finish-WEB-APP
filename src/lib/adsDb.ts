import "server-only";
import { prisma } from "./db";
import { AD_MATERIAL, AD_WHEN, adDates, pickDetails, type AdEvent, type AdInput, type AdPick } from "./ads";
import { permsOf } from "./gate";
import { isEmailList, mailConfigured, mailHtml, mailLinks, sendMail, type MailButton } from "./mail";
import { sendPush } from "./push";
import { getSettings } from "./settings";
import { berlinToday } from "./tasks";

/** Texte und Schalter der Werbeseite, Pflege im Werbungstool. Gespeichert in Setting. */
export const AD_SETTINGS = {
  werbung_online: "",
  werbung_mail: "",
  werbung_titel: "Werbung bei Floating Finish",
  werbung_text: "Zeig deine Marke im Livestream, vor Ort oder auf unserer Homepage. Wähle aus, was dich interessiert, und beantworte ein paar Fragen. Wir melden uns dann mit einem passenden Angebot.",
  werbung_danke: "Deine Anfrage ist bei uns angekommen. Wir schauen sie uns an und melden uns bei dir. Verbindlich ist noch nichts.",
};
export type AdSettings = typeof AD_SETTINGS;

export async function loadAdSettings(): Promise<AdSettings> {
  const rows = await prisma.setting.findMany({ where: { key: { in: Object.keys(AD_SETTINGS) } } });
  return { ...AD_SETTINGS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
}

export const loadActiveSlots = () => prisma.adSlot.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });

const iso = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;

/** Kommende Termine, die im Werbungstool freigegeben sind. */
export async function loadAdEvents(): Promise<AdEvent[]> {
  const today = new Date(berlinToday());
  const rows = await prisma.seriesEvent.findMany({ where: { adOffer: true, OR: [{ date: { gte: today } }, { endDate: { gte: today } }] }, orderBy: [{ date: "asc" }, { name: "asc" }], include: { series: true } });
  return rows.map((e) => ({ id: e.id, name: e.name, place: e.place, date: iso(e.date)!, endDate: iso(e.endDate), series: e.series.code, color: e.series.color }));
}

const HOUR = 36e5;
const MAX_PER_ADDRESS = 3; // Anfragen je Mailadresse und Stunde
const MAX_TOTAL = 40; // Anfragen insgesamt je Stunde, gegen automatisches Ausfüllen

export async function createInquiry(q: AdInput): Promise<{ id: string; number: number } | { error: string; status: number }> {
  const since = { gt: new Date(Date.now() - HOUR) };
  const [mine, all, slots, events] = await Promise.all([
    prisma.adInquiry.count({ where: { email: { equals: q.email, mode: "insensitive" }, createdAt: since } }),
    prisma.adInquiry.count({ where: { createdAt: since } }),
    loadActiveSlots(),
    q.whenMode === "TERMINE" ? loadAdEvents() : [],
  ]);
  if (mine >= MAX_PER_ADDRESS || all >= MAX_TOTAL) return { error: "Gerade sind zu viele Anfragen eingegangen. Bitte versuche es in einer Stunde noch einmal.", status: 429 };
  const picks: AdPick[] = [];
  for (const s of slots) {
    const p = q.slots.find((x) => x.id === s.id);
    if (!p) continue;
    if (!s.media.includes(p.media)) return { error: `Bitte bei „${s.name}“ angeben, was laufen soll`, status: 400 };
    picks.push({ id: s.id, name: s.name, unit: s.unit, priceFrom: s.priceFrom, maxSeconds: s.maxSeconds, media: p.media, seconds: p.media === "VIDEO" ? p.seconds : null, often: s.askOften ? (p.often ?? "OFFEN") : null, note: p.note });
  }
  if (picks.length !== new Set(q.slots.map((x) => x.id)).size) return { error: "Eine der Werbeflächen gibt es nicht mehr. Bitte lade die Seite neu und wähle noch einmal aus.", status: 409 };
  const chosen = events.filter((e) => q.eventIds.includes(e.id));
  if (q.whenMode === "TERMINE" && !chosen.length) return { error: "Bitte mindestens eine Veranstaltung auswählen", status: 400 };
  const range = q.whenMode === "ZEITRAUM";
  if (range && !q.dateFrom) return { error: "Bitte angeben, ab wann die Werbung laufen soll", status: 400 };
  if (range && q.dateTo && q.dateTo < q.dateFrom) return { error: "Das Ende liegt vor dem Anfang. Bitte prüfe den Zeitraum.", status: 400 };
  return prisma.adInquiry.create({
    data: {
      company: q.company, contactName: q.contactName, email: q.email, phone: q.phone || null, website: q.website || null,
      slots: picks, whenMode: q.whenMode, events: chosen,
      dateFrom: range ? new Date(q.dateFrom) : null, dateTo: range && q.dateTo ? new Date(q.dateTo) : null,
      content: q.content, material: q.material, materialUrl: q.materialUrl || null, budget: q.budget || null, message: q.message || null,
    },
    select: { id: true, number: true },
  });
}

async function mail(to: string, subject: string, text: string, buttons: MailButton[] = [], replyTo?: string) {
  let error: string | null = null;
  try {
    await sendMail({ to, replyTo, subject, text: [text, mailLinks(buttons)].filter(Boolean).join("\n\n"), html: mailHtml(text, buttons) });
  } catch (e) {
    error = e instanceof Error ? e.message.slice(0, 500) : "unbekannter Fehler";
  }
  await prisma.mailLog.create({ data: { to, subject, body: text, status: error ? "FEHLER" : "GESENDET", error, sentBy: "System" } });
}

/** Nach dem Absenden: Hinweis ans Team (Push und, wenn hinterlegt, Mail) und Bestätigung an den Kunden. Fehler halten die Anfrage nicht auf. */
export async function notifyInquiry(id: string, origin: string) {
  try {
    const [i, ad, s, users] = await Promise.all([
      prisma.adInquiry.findUniqueOrThrow({ where: { id } }),
      loadAdSettings(),
      getSettings(),
      prisma.user.findMany({ where: { active: true, role: { in: ["ADMIN", "PLANUNG"] } } }),
    ]);
    const picks = i.slots as AdPick[];
    const team = (await Promise.all(users.map(async (u) => ((await permsOf(u)).werbung === "NONE" ? [] : [u.id])))).flat();
    await sendPush(team, { title: "Neue Werbeanfrage", body: `W-${i.number} ${i.company}: ${picks.map((p) => p.name).join(", ")}`, url: `/werbetool/${i.id}`, tag: `werbung-${i.id}` }).catch(() => null);
    if (!mailConfigured()) return;
    const events = i.events as AdEvent[];
    // Nur feste Angaben, kein Freitext: Das Formular ist öffentlich und soll keine fremden Texte verschicken können
    const facts = [
      `Werbeflächen:\n${picks.map((p) => `  ${p.name} (${pickDetails(p)})`).join("\n")}`,
      `Wann: ${AD_WHEN[i.whenMode]}${events.length ? `\n${events.map((e) => `  ${adDates(e.date, e.endDate)}, ${e.name}`).join("\n")}` : i.dateFrom ? `, ${adDates(iso(i.dateFrom), iso(i.dateTo))}` : ""}`,
      `Material: ${AD_MATERIAL[i.material]}`,
    ].join("\n");
    if (ad.werbung_mail && isEmailList(ad.werbung_mail)) await mail(ad.werbung_mail, `Neue Werbeanfrage W-${i.number}`, `Von: ${i.company}, ${i.contactName}\n\n${facts}`, [{ label: "Anfrage öffnen", url: `${origin}/werbetool/${i.id}` }], i.email);
    await mail(i.email, `Deine Werbeanfrage W-${i.number}`, ["Hallo,", ad.werbung_danke, facts, s.mail_signatur].filter(Boolean).join("\n\n"));
  } catch (e) {
    console.error("Hinweise zur Werbeanfrage", e);
  }
}
