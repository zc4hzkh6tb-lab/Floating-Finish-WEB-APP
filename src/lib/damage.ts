import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { mailConfigured, mailHtml, mailLinks, sendMail } from "./mail";
import { sendPush } from "./push";
import { unitLabel } from "./scan";
import { getSettings } from "./settings";
import { PHYSICAL } from "./stock";

export const fmtWhen = (d: Date) => d.toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "short", timeStyle: "short" });

/** Auswahl für das Meldeformular: Artikel mit ihren Geräten, Jobs mit ihrem Material, Teams. */
export async function damageChoices(jobs: Prisma.BookingRequestWhereInput) {
  const [articles, bookings, teams] = await Promise.all([
    prisma.article.findMany({
      where: { active: true, ...PHYSICAL },
      orderBy: { name: "asc" },
      select: { id: true, name: true, number: true, units: { where: { status: { not: "AUSGEMUSTERT" } }, orderBy: { inventoryNo: "asc" }, select: { id: true, code: true, inventoryNo: true, serial: true } } },
    }),
    prisma.bookingRequest.findMany({ where: jobs, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, number: true, eventName: true, positions: { where: { articleId: { not: null } }, select: { articleId: true } } } }),
    prisma.crewTeam.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
  ]);
  return {
    articles: articles.map((a) => ({ id: a.id, name: a.name, number: a.number, units: a.units.map((u) => ({ id: u.id, label: [...new Set([unitLabel(u), u.serial].filter(Boolean))].join(" · SN ") })) })),
    jobs: bookings.map((b) => ({ id: b.id, label: `#${b.number} ${b.eventName}`, articleIds: [...new Set(b.positions.map((p) => p.articleId!))] })),
    teams,
  };
}
export type DamageChoices = Awaited<ReturnType<typeof damageChoices>>;

/**
 * Welchen Teams gehört das beschädigte Material? Die erste Angabe, die etwas ergibt, zählt:
 * Lagerort des Geräts, Person mit dem Gerät, Herkunft im Job, einziger Lagerort des Artikels, Team des Jobs.
 */
export async function owningTeams(r: { articleId: string; unitId: string | null; bookingId: string | null }): Promise<string[]> {
  const ofSite = async (siteId: string | null | undefined) => (siteId ? (await prisma.crewTeam.findMany({ where: { active: true, siteId }, select: { id: true } })).map((t) => t.id) : []);
  if (r.unitId) {
    const unit = await prisma.inventoryUnit.findUnique({ where: { id: r.unitId }, include: { holder: { select: { teams: { where: { active: true }, select: { id: true } } } } } });
    const own = unit?.siteId ? await ofSite(unit.siteId) : (unit?.holder?.teams.map((t) => t.id) ?? []);
    if (own.length) return own;
  }
  if (r.bookingId) {
    const borrowed = await prisma.jobPosition.findMany({ where: { bookingId: r.bookingId, articleId: r.articleId }, select: { fromSiteId: true } });
    const from = [...new Set(borrowed.map((p) => p.fromSiteId))];
    if (from.length === 1 && from[0]) {
      const own = await ofSite(from[0]);
      if (own.length) return own;
    }
  }
  const sites = await prisma.articleStock.findMany({ where: { articleId: r.articleId, quantity: { gt: 0 } }, select: { siteId: true } });
  if (sites.length === 1) {
    const own = await ofSite(sites[0].siteId);
    if (own.length) return own;
  }
  const job = r.bookingId ? await prisma.bookingRequest.findUnique({ where: { id: r.bookingId }, select: { teamId: true } }) : null;
  return job?.teamId ? [job.teamId] : [];
}

/** Empfänger: feste Personen, dazu Personen und Stammpersonal der Teams. Ist niemand eingetragen, die Admins. */
export async function damageRecipients(teamIds: string[]): Promise<string[]> {
  const [listed, teams] = await Promise.all([
    prisma.damageRecipient.findMany({ where: { user: { active: true }, OR: [{ teamId: null }, { teamId: { in: teamIds } }] }, select: { userId: true } }),
    prisma.crewTeam.findMany({ where: { id: { in: teamIds }, damageNotifyMembers: true }, select: { members: { where: { active: true }, select: { id: true } } } }),
  ]);
  const ids = new Set([...listed.map((x) => x.userId), ...teams.flatMap((t) => t.members.map((m) => m.id))]);
  if (ids.size) return [...ids];
  return (await prisma.user.findMany({ where: { active: true, role: "ADMIN" }, select: { id: true } })).map((u) => u.id);
}

/**
 * Empfänger festhalten und benachrichtigen. Wer die Meldung schon hat, bekommt sie nicht noch einmal,
 * wer sie selbst geschrieben hat, gar nicht. Push auf alle Geräte; ohne Push eine E-Mail, wenn der Versand eingerichtet ist.
 */
export async function notifyDamage(reportId: string, origin: string) {
  try {
    const r = await prisma.damageReport.findUnique({ where: { id: reportId }, include: { article: true, unit: true, booking: true, teams: true, notices: { select: { userId: true } } } });
    if (!r) return;
    const known = new Set([...r.notices.map((n) => n.userId), r.reporterId]);
    const fresh = (await damageRecipients(r.teams.map((t) => t.id))).filter((id) => !known.has(id));
    if (!fresh.length) return;
    await prisma.damageNotice.createMany({ data: fresh.map((userId) => ({ reportId, userId })), skipDuplicates: true });

    const device = `${r.quantity > 1 ? `${r.quantity}× ` : ""}${r.article.name}${r.unit ? ` (${unitLabel(r.unit)})` : ""}`;
    const path = `/app/schaden/${r.id}`;
    const title = `⚠ Schaden${r.teams.length ? ` ${r.teams.map((t) => t.name).join(", ")}` : ""}: ${device}`;
    await sendPush(fresh, { title, body: `${r.text.slice(0, 140)} · gemeldet von ${r.reportedBy}`, url: path, tag: `schaden-${r.id}` }, 3 * 86400);

    if (!mailConfigured()) return;
    const users = await prisma.user.findMany({ where: { id: { in: fresh }, email: { not: null }, pushSubs: { none: {} } }, select: { name: true, email: true } });
    if (!users.length) return;
    const s = await getSettings();
    const facts: [string, string | null | undefined][] = [
      ["Gerät", device],
      ["Team", r.teams.map((t) => t.name).join(", ")],
      ["Was", r.text],
      ["Wie", r.cause],
      ["Wann", r.happenedAt && `${fmtWhen(r.happenedAt)} Uhr`],
      ["Wo", r.place],
      ["Job", r.booking && `#${r.booking.number} ${r.booking.eventName}`],
      ["Gemeldet von", r.reportedBy],
    ];
    const buttons = [{ label: "Meldung ansehen", url: `${origin}${path}` }];
    for (const u of users) {
      if (!u.email) continue;
      const text = [`Hallo ${u.name},`, `es wurde ein Schaden gemeldet (S-${r.number}).`, facts.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("\n"), s.mail_signatur].filter(Boolean).join("\n\n");
      await sendMail({ to: u.email, subject: `Schaden S-${r.number}: ${device}`, text: `${text}\n\n${mailLinks(buttons)}`, html: mailHtml(text, buttons) }).catch((e) => console.error("Mail zur Schadensmeldung", e));
    }
  } catch (e) {
    // Die Meldung selbst ist gespeichert, eine gescheiterte Benachrichtigung darf sie nicht aufhalten
    console.error("Benachrichtigung zum Schaden", e);
  }
}
