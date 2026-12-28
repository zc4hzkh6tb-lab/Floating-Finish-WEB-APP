"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { autoSlot } from "@/lib/gear";
import { prisma } from "@/lib/db";
import { gate } from "@/lib/gate";
import { requireBackoffice } from "@/lib/auth";
import { RUNDOWN_KINDS } from "@/lib/show";
import { ensurePortal } from "@/lib/portal";
import { removeCustomerFile } from "@/lib/uploads";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const int = (f: FormData, k: string) => { const v = parseInt(str(f, k), 10); return Number.isFinite(v) ? v : null; };
const page = (id: string) => { revalidatePath(`/backoffice/anfragen/${id}`); revalidatePath(`/app/projekt/${id}`); };
async function log(bookingId: string, text: string) {
  const u = await requireBackoffice();
  await prisma.bookingEvent.create({ data: { bookingId, text, actor: u.name } });
}

// ---------- Sendeablauf ----------
export async function saveRundownItem(f: FormData) {
  await gate("jobs", "show.saveRundownItem", "Sendeablauf ändern", f);
  const bookingId = str(f, "id");
  const itemId = str(f, "itemId");
  const date = str(f, "date");
  const data = {
    title: str(f, "title"),
    kind: RUNDOWN_KINDS[str(f, "kind")] ? str(f, "kind") : "SONSTIGES",
    time: /^\d{2}:\d{2}$/.test(str(f, "time")) ? str(f, "time") : null,
    durationMin: int(f, "durationMin"),
    note: str(f, "note") || null,
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(date + "T00:00:00Z") : null,
  };
  if (!data.title) return;
  if (itemId) await prisma.rundownItem.update({ where: { id: itemId }, data });
  else {
    const last = await prisma.rundownItem.findFirst({ where: { bookingId }, orderBy: { sortOrder: "desc" } });
    await prisma.rundownItem.create({ data: { ...data, bookingId, sortOrder: (last?.sortOrder ?? 0) + 1 } });
  }
  page(bookingId);
}
export async function deleteRundownItem(f: FormData) {
  await gate("jobs", "show.deleteRundownItem", "Sendeablauf-Punkt löschen", f);
  await prisma.rundownItem.delete({ where: { id: str(f, "itemId") } });
  page(str(f, "id"));
}
export async function moveRundownItem(f: FormData) {
  await gate("jobs", "show.moveRundownItem", "Sendeablauf sortieren", f);
  const bookingId = str(f, "id");
  const list = await prisma.rundownItem.findMany({ where: { bookingId }, orderBy: [{ date: "asc" }, { sortOrder: "asc" }] });
  const i = list.findIndex((x) => x.id === str(f, "itemId"));
  const j = i + (str(f, "dir") === "up" ? -1 : 1);
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await prisma.$transaction(list.map((x, k) => prisma.rundownItem.update({ where: { id: x.id }, data: { sortOrder: k + 1 } })));
  page(bookingId);
}
/** Klassen aus der Anfrage (Freitext) als Punkte übernehmen. */
export async function importClasses(f: FormData) {
  await gate("jobs", "show.importClasses", "Klassen in Sendeablauf übernehmen", f);
  const bookingId = str(f, "id");
  const b = await prisma.bookingRequest.findUniqueOrThrow({ where: { id: bookingId }, include: { days: { orderBy: { date: "asc" }, take: 1 } } });
  const names = b.classes.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean);
  const last = await prisma.rundownItem.findFirst({ where: { bookingId }, orderBy: { sortOrder: "desc" } });
  let n = last?.sortOrder ?? 0;
  for (const title of names) await prisma.rundownItem.create({ data: { bookingId, title, kind: "KLASSE", date: b.days[0]?.date ?? null, sortOrder: ++n } });
  page(bookingId);
}

// ---------- Bericht, Portal, Kopie ----------
export async function saveReport(f: FormData) {
  await gate("jobs", "show.saveReport", "Bericht speichern", f);
  const id = str(f, "id");
  await prisma.bookingRequest.update({ where: { id }, data: { reportViews: int(f, "reportViews"), reportPeak: int(f, "reportPeak"), reportText: str(f, "reportText") || null, reportLinks: str(f, "reportLinks") || null } });
  page(id);
}
export async function enablePortal(f: FormData) {
  await gate("jobs", "show.enablePortal", "Kundenportal freigeben", f);
  const id = str(f, "id");
  await prisma.bookingRequest.update({ where: { id }, data: { portalBlocked: false } });
  await ensurePortal(id);
  await log(id, "Kundenportal freigegeben");
  page(id);
}
export async function disablePortal(f: FormData) {
  await gate("jobs", "show.disablePortal", "Kundenportal sperren", f);
  const id = str(f, "id");
  await prisma.bookingRequest.update({ where: { id }, data: { portalToken: null, portalBlocked: true } });
  await log(id, "Kundenportal gesperrt");
  page(id);
}
/** Datei im Kundenportal zeigen oder wieder ausblenden. */
export async function toggleFileVisible(f: FormData) {
  await gate("jobs", "show.toggleFileVisible", "Datei im Kundenportal zeigen/ausblenden", f);
  const id = str(f, "id");
  const visible = str(f, "visible") === "1";
  const file = await prisma.customerFile.update({ where: { id: str(f, "fileId"), bookingId: id }, data: { visibleToCustomer: visible }, select: { name: true } });
  await log(id, `Datei „${file.name}“ im Kundenportal ${visible ? "freigegeben" : "ausgeblendet"}`);
  page(id);
}
export async function deleteCustomerFile(f: FormData) {
  await gate("jobs", "show.deleteCustomerFile", "Kundendatei löschen", f);
  await removeCustomerFile(str(f, "fileId"));
  page(str(f, "id"));
}

/** Job fürs nächste Jahr kopieren: Eckdaten, Tage (+1 Jahr, gleicher Wochentag), Add-ons, Positionen, Zeiten, Sendeablauf. Ohne Personal, Angebote, Rechnungen. */
export async function copyJobNextYear(f: FormData) {
  await gate("jobs", "show.copyJobNextYear", "Job fürs nächste Jahr kopieren", f);
  const u = await requireBackoffice();
  const id = str(f, "id");
  const b = await prisma.bookingRequest.findUniqueOrThrow({
    where: { id },
    include: { days: { orderBy: { date: "asc" } }, series: true, addons: { include: { days: true } }, ledWall: true, positions: { orderBy: { sortOrder: "asc" } }, times: true, rundown: true },
  });
  const shift = (d: Date) => new Date(+d + 364 * 864e5); // 52 Wochen = gleicher Wochentag
  const copy = await prisma.bookingRequest.create({
    data: {
      status: "ANFRAGE", source: "INTERN", organizer: b.organizer, contactName: b.contactName, contactEmail: b.contactEmail, contactPhone: b.contactPhone,
      billingName: b.billingName, billingStreet: b.billingStreet, billingZip: b.billingZip, billingCity: b.billingCity, billingCountry: b.billingCountry, vatId: b.vatId,
      billingContactName: b.billingContactName, billingContactEmail: b.billingContactEmail, billingContactPhone: b.billingContactPhone, extraContacts: b.extraContacts ?? undefined,
      eventName: b.eventName.replace(/\b(20\d\d)\b/, (y) => String(Number(y) + 1)), eventLocation: b.eventLocation, expectedVisitors: b.expectedVisitors,
      classes: b.classes, otherSeries: b.otherSeries, catering: b.catering, accommodation: b.accommodation, internet: b.internet, notes: b.notes,
      perspectives: b.perspectives, speakers: b.speakers, ledPlayout: b.ledPlayout, ledWallSource: b.ledWallSource, packageId: b.packageId, internalNotes: b.internalNotes,
      organizerId: b.organizerId, locationId: b.locationId, ownerId: b.ownerId, teamId: b.teamId, copiedFromId: b.id,
      series: { create: b.series.map((s) => ({ seriesId: s.seriesId })) },
      ...(b.ledWall ? { ledWall: { create: { count: b.ledWall.count, size: b.ledWall.size, placements: b.ledWall.placements, hasMount: b.ledWall.hasMount, mountInfo: b.ledWall.mountInfo } } } : {}),
    },
  });
  const dayMap = new Map<string, string>();
  for (const d of b.days) {
    const nd = await prisma.bookingDay.create({ data: { bookingId: copy.id, date: shift(d.date), startTime: d.startTime, endTime: d.endTime, note: d.note, seriesCodes: d.seriesCodes } });
    dayMap.set(d.id, nd.id);
  }
  for (const a of b.addons) await prisma.bookingAddon.create({ data: { bookingId: copy.id, addonId: a.addonId, days: { create: a.days.map((x) => ({ dayId: dayMap.get(x.dayId)! })).filter((x) => x.dayId) } } });
  // Positionen mit Baum
  const posMap = new Map<string, string>();
  // Mitgebrachtes Material und dafür automatisch angelegte Platzhalter kommen erst mit der neuen Zusage wieder hinein
  const gearParents = new Set(b.positions.filter((p) => p.staffRequestId).map((p) => p.parentId));
  const kept = b.positions.filter((p) => !p.staffRequestId && !(gearParents.has(p.id) && autoSlot(p)));
  for (const p of kept) {
    const { id: oldId, bookingId: _b, parentId, rentStatus: _r, supplierId: _s, ...rest } = p;
    void _b; void _r; void _s;
    const np = await prisma.jobPosition.create({ data: { ...rest, bookingId: copy.id, parentId: parentId ? posMap.get(parentId) ?? null : null, packed: false } });
    posMap.set(oldId, np.id);
  }
  for (const t of b.times) await prisma.bookingTime.create({ data: { bookingId: copy.id, label: t.label, date: shift(t.date), time: t.time, endTime: t.endTime, note: t.note } });
  for (const r of b.rundown) await prisma.rundownItem.create({ data: { bookingId: copy.id, title: r.title, kind: r.kind, time: r.time, durationMin: r.durationMin, note: r.note, sortOrder: r.sortOrder, date: r.date ? shift(r.date) : null } });
  await prisma.bookingEvent.create({ data: { bookingId: copy.id, text: `Kopiert aus Job #${b.number} (Vorjahr)`, actor: u.name } });
  await log(id, `Für nächstes Jahr kopiert → Job #${copy.number}`);
  redirect(`/backoffice/anfragen/${copy.id}`);
}
