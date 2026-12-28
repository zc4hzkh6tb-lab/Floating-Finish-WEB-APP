import "server-only";
import { prisma } from "./db";
import { LED_PLACEMENTS, LED_SOURCE, type LedPlacement, type LedSource } from "./booking";
import { readContacts, recipientOf } from "./contacts";
import { offerSum } from "./folderDb";
import type { Folder } from "./folder";
import { eur, fmtDay } from "./labels";
import { isEmailList, mailConfigured, mailHtml, mailLinks, sendMail, type MailButton } from "./mail";
import { NEED_AREAS } from "./needs";
import { ensurePortal, portalUrl } from "./portal";
import { getSettings } from "./settings";
import { loadFunding } from "./fundingDb";

/** Knopf zum Kundenportal, leer wenn das Büro es gesperrt hat. */
async function portalButton(bookingId: string, origin: string, auto = false): Promise<MailButton[]> {
  const token = await ensurePortal(bookingId, auto);
  return token ? [{ label: "Zum Kundenportal", url: portalUrl(origin, token) }] : [];
}

const MAX_PER_HOUR = 3; // je Adresse, damit niemand über das Formular fremde Postfächer füllt
/** Freitext aus dem öffentlichen Formular: ohne Links, damit sich die Mail nicht für Werbung missbrauchen lässt. */
const safe = (v: string | null | undefined, max = 200) => (v ?? "").replace(/(https?:\/\/|www\.)\S+/gi, "[Link entfernt]").replace(/\s+/g, " ").trim().slice(0, max);

/** Automatische Mail an den Kunden. Fehler landen im Verlauf und halten den Vorgang nicht auf. */
async function autoMail(m: { bookingId: string; to: string; subject: string; text: string; buttons: MailButton[]; what: string }) {
  const note = (text: string) => prisma.bookingEvent.create({ data: { bookingId: m.bookingId, actor: "System", text } });
  if (!m.to || !isEmailList(m.to)) return;
  if (!mailConfigured()) return void (await note(`${m.what} nicht verschickt: E-Mail-Versand ist noch nicht eingerichtet`));
  const recent = await prisma.mailLog.count({ where: { to: { equals: m.to, mode: "insensitive" }, sentBy: "System", createdAt: { gt: new Date(Date.now() - 36e5) } } });
  if (recent >= MAX_PER_HOUR) return void (await note(`${m.what} nicht verschickt: zu viele Mails an ${m.to} in der letzten Stunde`));
  let error: string | null = null;
  try {
    await sendMail({ to: m.to, subject: m.subject, text: [m.text, mailLinks(m.buttons)].filter(Boolean).join("\n\n"), html: mailHtml(m.text, m.buttons) });
  } catch (e) {
    error = e instanceof Error ? e.message.slice(0, 500) : "unbekannter Fehler";
  }
  await prisma.mailLog.create({ data: { bookingId: m.bookingId, to: m.to, subject: m.subject, body: m.text, status: error ? "FEHLER" : "GESENDET", error, sentBy: "System" } });
  await note(error ? `${m.what} an ${m.to} fehlgeschlagen: ${error}` : `${m.what} an ${m.to} gesendet`);
}

/** Bestätigung nach einer Anfrage mit allem, was der Kunde angefragt hat. */
export async function mailRequestReceived(bookingId: string, origin: string) {
  try {
    const [b, s] = await Promise.all([
      prisma.bookingRequest.findUnique({
        where: { id: bookingId },
        include: { days: { orderBy: { date: "asc" } }, series: { include: { series: true } }, package: true, addons: { include: { addon: true, days: { include: { day: true } } }, orderBy: { addon: { sortOrder: "asc" } } }, ledWall: true },
      }),
      getSettings(),
    ]);
    if (!b?.contactEmail || !s.mail_anfrage_text.trim()) return;
    const playout = b.ledPlayout ? await prisma.ledPlayoutOption.findUnique({ where: { code: b.ledPlayout } }) : null;
    const funding = await loadFunding();
    const lines: [string, string | null | undefined][] = [
      ["Anfrage", `#${b.number}`],
      ["Veranstaltung", safe(b.eventName)],
      ["Veranstalter", safe(b.organizer)],
      ["Ort", safe(b.eventLocation)],
      ["Ansprechpartner vor Ort", b.billingName ? [b.contactName, b.contactPhone].map((x) => safe(x)).filter(Boolean).join(", ") : null],
      ["Weitere Kontakte", readContacts(b.extraContacts).map((c) => `${safe(c.role)}: ${[c.name, c.phone, c.email].map((x) => safe(x)).filter(Boolean).join(", ")}`).join("\n  ")],
      ["Rechnungsanschrift", b.billingName ? recipientOf(b).map((x) => safe(x)).join("\n  ") : null],
      ["Umsatzsteuer-ID", safe(b.vatId)],
      ["Finanzen", b.billingName ? [b.billingContactName, b.billingContactPhone, b.billingContactEmail].map((x) => safe(x)).filter(Boolean).join(", ") : null],
      ["Termine", b.days.map((d) => (b.source === "SCHNELL" ? fmtDay(d.date) : `${fmtDay(d.date)}, ${d.startTime}–${d.endTime} Uhr${d.seriesCodes.length ? ` (${b.series.filter((x) => d.seriesCodes.includes(x.series.code)).map((x) => x.series.name).join(", ")})` : ""}`)).join("\n  ")],
      ["Serien", [...b.series.map((x) => x.series.name), safe(b.otherSeries)].filter(Boolean).join(", ")],
      ...b.series.map((x): [string, string | undefined] => [`Vorgaben ${x.series.name}`, funding.series[x.series.code]?.rules.replace(/\n/g, "\n  ")]),
      ["Klassen", safe(b.classes, 500)],
      ["Paket", b.package?.name ?? (b.source === "BUCHUNG" ? "individuelles Angebot" : null)],
      ["Kameraperspektiven", b.perspectives?.toString()],
      ["Sprecher", b.speakers?.toString()],
      ["Add-ons", b.addons.map((a) => `${a.addon.name}${a.days.length && a.days.length < b.days.length ? ` (${a.days.map((d) => fmtDay(d.day.date)).join(", ")})` : ""}`).join("\n  ")],
      ["LED-Wand", b.ledWall ? `${b.ledWall.count} × ${b.ledWall.size}, ${b.ledWall.placements.map((p) => LED_PLACEMENTS[p as LedPlacement] ?? p).join(", ")}` : b.ledWallSource ? LED_SOURCE[b.ledWallSource as LedSource] : null],
      ["Inhalt auf der Wand", b.ledWallSource === "KEINE" ? null : playout?.name],
      ["Nachricht", safe(b.notes, 1000)],
    ];
    const text = [`Hallo ${safe(b.contactName, 80)},`, s.mail_anfrage_text.trim(), lines.filter(([, v]) => v).map(([k, v]) => (v!.includes("\n") ? `${k}:\n  ${v}` : `${k}: ${v}`)).join("\n"), s.mail_signatur].filter(Boolean).join("\n\n");
    await autoMail({ bookingId, to: b.contactEmail, subject: `Deine Anfrage #${b.number}: ${safe(b.eventName, 100)}`, text, buttons: await portalButton(bookingId, origin, true), what: "Bestätigungsmail zur Anfrage" });
  } catch (e) {
    console.error("Bestätigungsmail zur Anfrage", e);
  }
}

/** Nach der verbindlichen Bestätigung: Zusammenfassung und Link zur bestätigten Mappe. */
export async function mailOfferAccepted(bookingId: string, f: Folder, by: string, at: Date, url: string, origin: string) {
  try {
    const [b, s] = await Promise.all([prisma.bookingRequest.findUnique({ where: { id: bookingId }, select: { contactEmail: true, contactName: true } }), getSettings()]);
    if (!b?.contactEmail || !s.mail_bestaetigt_text.trim()) return;
    const when = at.toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short" });
    const text = [
      `Hallo ${b.contactName},`,
      s.mail_bestaetigt_text.trim(),
      [`Angebot: A-${f.offer.number}`, `Veranstaltung: ${f.job.eventName}, ${f.job.location}`, `Termine: ${f.job.days.join(" | ")}`, `Gesamtpreis inkl. MwSt.: ${eur(offerSum(f.offer).gross)}`, `Bestätigt von: ${by} am ${when} Uhr`].join("\n"),
      f.needs.length ? `Das stellt der Auftraggeber:\n${f.needs.map((n) => `- ${NEED_AREAS[n.area] ?? n.area}: ${[n.name, n.amount, n.place].filter(Boolean).join(", ")}`).join("\n")}` : "",
      s.mail_signatur,
    ].filter(Boolean).join("\n\n");
    await autoMail({ bookingId, to: b.contactEmail, subject: `Auftrag bestätigt: ${f.job.eventName} (A-${f.offer.number})`, text, buttons: [{ label: "Bestätigte Mappe ansehen", url }, ...(await portalButton(bookingId, origin))], what: `Auftragsbestätigung zu A-${f.offer.number}` });
  } catch (e) {
    console.error("Mail nach Angebotsbestätigung", e);
  }
}
