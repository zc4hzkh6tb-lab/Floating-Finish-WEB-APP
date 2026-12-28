"use server";

import { closeOfferTasks, offerFollowUp } from "@/lib/tasks";

import { matchTeamDevices } from "./position-actions";
import { mergeFunding } from "@/lib/funding";
import { jobFunding, loadFunding } from "@/lib/fundingDb";
import { POS_KINDS, billableQty, customerName, type PosKind } from "@/lib/positions";

import { suggestNeeds } from "@/lib/folderDb";
import { ensurePortal } from "@/lib/portal";
import { gate, runApproved } from "@/lib/gate";

import { createQuickRequest, quickSchema } from "@/lib/quick";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sendPush } from "@/lib/push";
import type { OfferStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireBackoffice } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { OTHER_ROLE, type ExtraContact } from "@/lib/contacts";
import { DOC_TYPES, OFFER_STATUS } from "@/lib/labels";
import { snapshot } from "@/lib/documents";
import { applyEventTemplate } from "@/lib/eventTemplates";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const opt = (f: FormData, k: string) => str(f, k) || null;
const num = (f: FormData, k: string, d = 0) => {
  const v = parseFloat(str(f, k).replace(",", "."));
  return Number.isFinite(v) ? v : d;
};
/** Weitere Kontakte aus dem Formular: vier Felder je Zeile, ganz leere Zeilen fallen weg. */
function extraContacts(f: FormData): ExtraContact[] {
  const col = (k: string) => f.getAll(k).map((v) => String(v).trim());
  const [role, name, phone, email] = ["ecRole", "ecName", "ecPhone", "ecEmail"].map(col);
  return name.map((n, i) => ({ role: role[i] || OTHER_ROLE, name: n, phone: phone[i] ?? "", email: email[i] ?? "" })).filter((c) => c.name || c.phone || c.email);
}
const page = (id: string) => revalidatePath(`/backoffice/anfragen/${id}`);
async function log(bookingId: string, text: string) {
  const u = await requireBackoffice();
  await prisma.bookingEvent.create({ data: { bookingId, actor: u.name, text } });
}

// ---------- Zuordnung Veranstalter / Location ----------
export async function linkContacts(f: FormData) {
  await gate("jobs", "job.linkContacts", "Veranstalter/Location zuordnen", f);
  await requireBackoffice();
  const id = str(f, "id");
  await prisma.bookingRequest.update({ where: { id }, data: { organizerId: opt(f, "organizerId"), locationId: opt(f, "locationId") } });
  page(id);
}
export async function organizerFromBooking(f: FormData) {
  await gate("kontakte", "job.organizerFromBooking", "Veranstalter aus Job anlegen", f);
  await requireBackoffice();
  const b = await prisma.bookingRequest.findUniqueOrThrow({ where: { id: str(f, "id") } });
  const o = await prisma.organizer.create({ data: {
    name: b.organizer, contactName: b.billingContactName || b.contactName, email: b.billingContactEmail || b.contactEmail || null, phone: b.billingContactPhone || b.contactPhone,
    street: b.billingStreet, zip: b.billingZip, city: b.billingCity, country: b.billingCountry, vatId: b.vatId,
    billingName: b.billingName && b.billingName !== b.organizer ? b.billingName : null, billingEmail: b.billingContactEmail,
    ...(b.billingContactName ? { eventContactName: b.contactName, eventContactPhone: b.contactPhone } : {}),
  } });
  await prisma.bookingRequest.update({ where: { id: b.id }, data: { organizerId: o.id } });
  await log(b.id, `Veranstalter „${o.name}“ in die Stammdaten übernommen`);
  page(b.id);
}
export async function locationFromBooking(f: FormData) {
  await gate("kontakte", "job.locationFromBooking", "Location aus Job anlegen", f);
  await requireBackoffice();
  const b = await prisma.bookingRequest.findUniqueOrThrow({ where: { id: str(f, "id") } });
  const l = await prisma.location.create({ data: { name: b.eventLocation.split(",")[0] || b.eventLocation, street: b.eventLocation, internet: b.internet } });
  await prisma.bookingRequest.update({ where: { id: b.id }, data: { locationId: l.id } });
  await log(b.id, `Location „${l.name}“ in die Stammdaten übernommen`);
  page(b.id);
}

// ---------- Materialliste ----------
export async function generateMaterial(f: FormData) {
  await gate("jobs", "job.generateMaterial", "Materialliste erzeugen", f);
  await requireBackoffice();
  const id = str(f, "id");
  const b = await prisma.bookingRequest.findUniqueOrThrow({
    where: { id },
    include: { package: { include: { rig: { include: { items: { include: { article: true } } } } } }, addons: { include: { addon: { include: { articles: { include: { article: true } } } } } } },
  });
  const rows = new Map<string, { name: string; quantity: number; source: string }>();
  const add = (articleId: string, name: string, qty: number, source: string) => {
    const cur = rows.get(articleId);
    if (cur) cur.quantity += qty;
    else rows.set(articleId, { name, quantity: qty, source });
  };
  for (const i of b.package?.rig?.items ?? []) add(i.articleId, i.article.name, i.quantity, "PAKET");
  for (const a of b.addons) for (const i of a.addon.articles) add(i.articleId, i.article.name, i.quantity, "ADDON");
  await prisma.$transaction([
    prisma.materialItem.deleteMany({ where: { bookingId: id, source: { not: "MANUELL" } } }),
    prisma.materialItem.createMany({ data: [...rows].map(([articleId, r], i) => ({ bookingId: id, articleId, name: r.name, quantity: r.quantity, source: r.source, sortOrder: i })) }),
  ]);
  await log(id, `Materialliste aus Paket und Add-ons erzeugt (${rows.size} Positionen)`);
  page(id);
}
export async function addMaterial(f: FormData) {
  await gate("jobs", "job.addMaterial", "Material hinzufügen", f);
  await requireBackoffice();
  const id = str(f, "id");
  const articleId = opt(f, "articleId");
  const art = articleId ? await prisma.article.findUnique({ where: { id: articleId } }) : null;
  const name = art?.name ?? str(f, "name");
  if (!name) return;
  await prisma.materialItem.create({ data: { bookingId: id, articleId: art?.id ?? null, name, quantity: Math.max(1, Math.round(num(f, "quantity", 1))), note: opt(f, "note"), source: "MANUELL", sortOrder: 999 } });
  page(id);
}
export async function updateMaterial(f: FormData) {
  await gate("jobs", "job.updateMaterial", "Material ändern", f);
  await requireBackoffice();
  await prisma.materialItem.update({ where: { id: str(f, "itemId") }, data: { quantity: Math.max(1, Math.round(num(f, "quantity", 1))), packed: f.get("packed") === "on", note: opt(f, "note") } });
  page(str(f, "id"));
}
export async function deleteMaterial(f: FormData) {
  await gate("jobs", "job.deleteMaterial", "Material entfernen", f);
  await requireBackoffice();
  await prisma.materialItem.delete({ where: { id: str(f, "itemId") } });
  page(str(f, "id"));
}

// ---------- Angebote ----------
export async function createOffer(f: FormData) {
  await gate("angebote", "job.createOffer", "Angebot erstellen", f);
  await requireBackoffice();
  const id = str(f, "id");
  const s = await getSettings();
  const b = await prisma.bookingRequest.findUniqueOrThrow({ where: { id }, include: { days: true, package: true, addons: { include: { addon: true, days: true } }, ledWall: true } });
  const items: { kind?: string; level?: number; name: string; description?: string; quantity: number; unit: string; unitPrice: number; discount?: number }[] = [];
  if (b.package) items.push({ name: `Livestream-Paket ${b.package.name}`, description: b.package.description, quantity: b.days.length || 1, unit: "Tag", unitPrice: b.package.price ?? 0 });
  else items.push({ name: "Individuelles Livestream-Paket", description: "nach Absprache", quantity: b.days.length || 1, unit: "Tag", unitPrice: 0 });
  for (const a of b.addons) {
    const extra = a.addon.isLedWall && b.ledWall ? `${b.ledWall.count} × ${b.ledWall.size}, Lieferung und Aufbau` : (a.addon.description ?? undefined);
    items.push({ name: a.addon.name, description: extra, quantity: (a.days.length || 1) * (a.addon.isLedWall && b.ledWall ? b.ledWall.count : 1), unit: "Tag", unitPrice: a.addon.price ?? 0 });
  }
  for (const x of (await jobFunding(id)).lines) items.push({ kind: "FUNDING", name: x.name, description: x.description, quantity: 1, unit: "pauschal", unitPrice: -x.amount });
  // Gibt es Positionen im Job, werden diese mit Gliederung übernommen.
  // Artikel ohne Preis bleiben intern, außer „zero“ ist gesetzt (dann als „inklusive“). Bundle-Bestandteile stehen in der Beschreibung.
  const zero = f.get("zero") === "on";
  type It = { kind: string; level: number; name: string; description?: string; quantity: number; unit: string; unitPrice: number; discount?: number };
  const positions = await (await prisma.jobPosition.findMany({ where: { bookingId: id }, orderBy: { sortOrder: "asc" }, include: { article: { select: { name: true, standsFor: { select: { name: true } } } }, placeholder: { select: { name: true } } } })).map((p) => ({ ...p, name: customerName(p) }));
  if (positions.some((p) => POS_KINDS[p.kind as PosKind]?.priced)) {
    items.length = 0;
    const byId = new Map(positions.map((p) => [p.id, p]));
    const shown = new Set<string>();
    const lvl = (p: (typeof positions)[number]) => { let n = 0; for (let q = p.parentId ? byId.get(p.parentId) : undefined; q; q = q.parentId ? byId.get(q.parentId) : undefined) if (shown.has(q.id)) n++; return n; };
    const out: It[] = [];
    // „nicht drucken“ gilt auch für alle Unterpositionen
    const hidden = new Set<string>();
    for (const p of positions) if (p.hidden || (p.parentId && hidden.has(p.parentId))) hidden.add(p.id);
    for (const p of positions) {
      const def = POS_KINDS[p.kind as PosKind];
      if (!def || hidden.has(p.id)) continue;
      if (p.kind === "HEADING") { out.push({ kind: "HEADING", level: 0, name: p.name, quantity: 0, unit: "", unitPrice: 0 }); continue; }
      if (p.kind === "SUBTOTAL") { out.push({ kind: "SUBTOTAL", level: 0, name: p.name || "Zwischensumme", quantity: 0, unit: "", unitPrice: 0 }); continue; }
      if (p.kind === "NOTE") { out.push({ kind: "NOTE", level: 0, name: p.description || p.name, quantity: 0, unit: "", unitPrice: 0 }); continue; }
      const qty = billableQty(p);
      const inRig = p.includedQty > 0;
      // komplett in der Anlage enthalten: nicht berechnen
      if (inRig && qty === 0 && !zero) continue;
      if (p.kind === "ARTICLE" && p.unitPrice === 0 && !zero) continue;
      if (p.bundleChild && !zero) continue;
      const bundleParts = positions.filter((c) => c.parentId === p.id && c.bundleChild);
      const rent = def.rent && p.days !== 1;
      const desc = [
        p.description,
        rent ? `${(inRig && qty === 0 ? p.quantity : qty).toLocaleString("de-DE")} ${p.unit} × Faktor ${p.days.toLocaleString("de-DE")}` : "",
        bundleParts.length && !zero && !p.placeholderId ? `enthält: ${bundleParts.map((c) => `${c.quantity.toLocaleString("de-DE")}× ${c.name}`).join(", ")}` : "",
        inRig && qty > 0 ? `Zusatzmaterial (${p.includedQty.toLocaleString("de-DE")} in der Anlage enthalten)` : "",
        inRig && qty === 0 ? "in der Anlage enthalten" : p.unitPrice === 0 ? "inklusive" : "",
      ].filter(Boolean).join(" · ");
      const shownQty = inRig && qty === 0 ? p.quantity : qty;
      out.push({ kind: p.kind === "FUNDING" ? "FUNDING" : "ITEM", level: lvl(p), name: p.name, description: desc || undefined, quantity: rent ? shownQty * p.days : shownQty, unit: rent ? "Tag" : p.unit, unitPrice: inRig && qty === 0 ? 0 : p.unitPrice, discount: p.discount });
      shown.add(p.id);
    }
    // leere Überschriften (alles darunter intern) weglassen
    for (let i = out.length - 1; i >= 0; i--) if (out[i].kind === "HEADING" && (!out[i + 1] || out[i + 1].kind === "HEADING" || out[i + 1].kind === "SUBTOTAL")) out.splice(i, 1);
    items.push(...out);
  }
  // Zuschuss je nach Einstellung in den Paketpreis einrechnen oder als eigene Zeile zeigen
  const funding = await loadFunding();
  const final = (funding.show === "HINWEIS" ? mergeFunding(items.map((i) => ({ ...i, kind: i.kind ?? "ITEM" }))) : items).map((i) => ({ ...i, kind: i.kind === "FUNDING" ? "ITEM" : i.kind }));
  const valid = new Date(Date.now() + (parseInt(s.angebot_gueltig_tage, 10) || 30) * 864e5);
  // Vorhandenen Entwurf aktualisieren statt neues Angebot anlegen
  const draftId = opt(f, "offerId");
  const draft = draftId ? await prisma.offer.findFirst({ where: { id: draftId, bookingId: id, status: "ENTWURF" } }) : null;
  let o;
  if (draft) {
    await prisma.offerItem.deleteMany({ where: { offerId: draft.id } });
    o = await prisma.offer.update({ where: { id: draft.id }, data: { items: { create: final.map((it, i) => ({ ...it, position: i + 1 })) } } });
    await log(id, `Angebot A-${o.number} aus Positionen aktualisiert`);
    redirect(f.get("print") ? `/backoffice/angebote/${o.id}/druck` : `/backoffice/angebote/${o.id}`);
  }
  o = await prisma.offer.create({
    data: {
      bookingId: id,
      title: `Angebot Livestream ${b.eventName}`,
      intro: s.angebot_einleitung,
      outro: s.angebot_schluss,
      vatRate: parseFloat(s.mwst.replace(",", ".")) || 19,
      validUntil: valid,
      items: { create: final.map((it, i) => ({ ...it, position: i + 1 })) },
    },
  });
  // Beistellungen für die Auftraggebermappe vorschlagen, solange noch keine eingetragen sind
  if (!(await prisma.jobNeed.count({ where: { bookingId: id } }))) await suggestNeeds(id);
  await log(id, `Angebot A-${o.number} erstellt`);
  if (b.status === "ANFRAGE" || b.status === "SCHNELLANFRAGE") {
    await prisma.bookingRequest.update({ where: { id }, data: { status: "ANGEBOT" } });
    await log(id, `Status: ${b.status === "ANFRAGE" ? "Anfrage" : "Schnellanfrage"} → Angebot`);
  }
  redirect(f.get("print") ? `/backoffice/angebote/${o.id}/druck` : `/backoffice/angebote/${o.id}`);
}
/** Wie createOffer, danach direkt die Druckansicht. */
export async function printOfferFromPositions(f: FormData) {
  f.set("print", "1");
  return createOffer(f);
}
export async function saveOffer(f: FormData) {
  await gate("angebote", "job.saveOffer", "Angebot speichern", f);
  await requireBackoffice();
  const id = str(f, "offerId");
  await prisma.offer.update({
    where: { id },
    data: { title: str(f, "title"), intro: opt(f, "intro"), outro: opt(f, "outro"), vatRate: num(f, "vatRate", 19), validUntil: str(f, "validUntil") ? new Date(str(f, "validUntil") + "T00:00:00Z") : null },
  });
  revalidatePath(`/backoffice/angebote/${id}`);
}
export async function setOfferStatus(f: FormData) {
  await gate("angebote", "job.setOfferStatus", "Angebotsstatus ändern", f);
  await requireBackoffice();
  const id = str(f, "offerId");
  const status = str(f, "status") as OfferStatus;
  const o = await prisma.offer.update({ where: { id }, data: { status } });
  await log(o.bookingId, `Angebot A-${o.number}: ${OFFER_STATUS[status]}`);
  const me = (await requireBackoffice()).name;
  if (status === "VERSENDET") await offerFollowUp(o.id, me);
  if (status === "ANGENOMMEN" || status === "ABGELEHNT") await closeOfferTasks(o.id, me);
  if (status === "ANGENOMMEN") await prisma.bookingRequest.update({ where: { id: o.bookingId }, data: { status: "BESTAETIGT" } });
  revalidatePath(`/backoffice/angebote/${id}`);
  page(o.bookingId);
}
export async function saveOfferItem(f: FormData) {
  await gate("angebote", "job.saveOfferItem", "Angebotsposition speichern", f);
  await requireBackoffice();
  const offerId = str(f, "offerId");
  const data = { name: str(f, "name"), description: opt(f, "description"), quantity: num(f, "quantity", 1), unit: str(f, "unit") || "Stk", unitPrice: num(f, "unitPrice"), discount: Math.min(100, Math.max(0, num(f, "discount"))), position: Math.round(num(f, "position", 99)) };
  if (!data.name) return;
  const itemId = str(f, "itemId");
  if (itemId) await prisma.offerItem.update({ where: { id: itemId }, data });
  else await prisma.offerItem.create({ data: { ...data, offerId } });
  revalidatePath(`/backoffice/angebote/${offerId}`);
}
export async function deleteOfferItem(f: FormData) {
  await gate("angebote", "job.deleteOfferItem", "Angebotsposition löschen", f);
  await requireBackoffice();
  await prisma.offerItem.delete({ where: { id: str(f, "itemId") } });
  revalidatePath(`/backoffice/angebote/${str(f, "offerId")}`);
}
export async function deleteOffer(f: FormData) {
  await gate("angebote", "job.deleteOffer", "Angebot löschen", f);
  await requireBackoffice();
  const o = await prisma.offer.delete({ where: { id: str(f, "offerId") } });
  await log(o.bookingId, `Angebot A-${o.number} gelöscht`);
  redirect(`/backoffice/anfragen/${o.bookingId}`);
}

// ---------- Pläne, Checklisten, Chat ----------
export async function createPlan(f: FormData) {
  await gate("jobs", "job.createPlan", "Plan anlegen", f);
  await requireBackoffice();
  const bookingId = opt(f, "id");
  const b = bookingId ? await prisma.bookingRequest.findUnique({ where: { id: bookingId } }) : null;
  const tpl = opt(f, "templateId") ? await prisma.plan.findUnique({ where: { id: str(f, "templateId") } }) : null;
  const data = (tpl?.data as Prisma.InputJsonValue | undefined) ?? { items: [], lines: [] };
  const p = await prisma.plan.create({ data: { name: str(f, "name") || (b ? `Aufbauplan ${b.eventName}` : tpl ? tpl.name : "Neuer Plan"), bookingId, data } });
  redirect(`/backoffice/plaene/${p.id}`);
}
export async function addChecklist(f: FormData) {
  await gate("jobs", "job.addChecklist", "Checkliste hinzufügen", f);
  await requireBackoffice();
  const id = str(f, "id");
  const t = await prisma.checklistTemplate.findUnique({ where: { id: str(f, "templateId") } });
  if (!t) return;
  await prisma.checklist.deleteMany({ where: { bookingId: id, templateId: t.id, userId: null, removed: true } });
  await prisma.checklist.create({ data: { bookingId: id, templateId: t.id, name: t.name, items: { create: t.items.map((text, i) => ({ text, sortOrder: i })) } } });
  page(id);
}
/** Jobindividuelle Checkliste ohne Vorlage. */
export async function createChecklist(f: FormData) {
  await gate("jobs", "job.createChecklist", "Eigene Checkliste anlegen", f);
  await requireBackoffice();
  const id = str(f, "id");
  const items = str(f, "items").split("\n").map((x) => x.trim()).filter(Boolean);
  await prisma.checklist.create({ data: { bookingId: id, name: str(f, "name") || "Checkliste", items: { create: items.map((text, i) => ({ text, sortOrder: i })) } } });
  page(id);
}
export async function addChecklistItem(f: FormData) {
  await gate("jobs", "job.addChecklistItem", "Checklistenpunkt hinzufügen", f);
  await requireBackoffice();
  const checklistId = str(f, "checklistId");
  const text = str(f, "text");
  if (text) {
    const max = await prisma.checklistItem.aggregate({ where: { checklistId }, _max: { sortOrder: true } });
    await prisma.checklistItem.create({ data: { checklistId, text, sortOrder: (max._max.sortOrder ?? 0) + 1 } });
  }
  page(str(f, "id"));
}
export async function deleteChecklistItem(f: FormData) {
  await gate("jobs", "job.deleteChecklistItem", "Checklistenpunkt entfernen", f);
  await requireBackoffice();
  await prisma.checklistItem.delete({ where: { id: str(f, "itemId") } });
  page(str(f, "id"));
}
export async function toggleJobChecklistItem(f: FormData) {
  await gate("jobs", "job.toggleJobChecklistItem", "Checklistenpunkt abhaken", f);
  const user = await requireBackoffice();
  const it = await prisma.checklistItem.findUniqueOrThrow({ where: { id: str(f, "itemId") } });
  await prisma.checklistItem.update({ where: { id: it.id }, data: it.done ? { done: false, doneBy: null, doneAt: null } : { done: true, doneBy: user.name, doneAt: new Date() } });
  page(str(f, "id"));
}
/** Checkliste eines Jobs als globale Vorlage speichern. */
export async function checklistToTemplate(f: FormData) {
  await gate("plaene", "job.checklistToTemplate", "Checkliste als Vorlage speichern", f);
  await requireBackoffice();
  const c = await prisma.checklist.findUniqueOrThrow({ where: { id: str(f, "checklistId") }, include: { items: { orderBy: { sortOrder: "asc" } } } });
  await prisma.checklistTemplate.create({ data: { name: c.name, items: c.items.map((i) => i.text), favorite: f.get("favorite") === "on" } });
  page(str(f, "id"));
}
export async function deleteChecklist(f: FormData) {
  await gate("jobs", "job.deleteChecklist", "Checkliste entfernen", f);
  await requireBackoffice();
  // Nur ausblenden: sonst käme eine automatische Liste beim nächsten Öffnen wieder
  await prisma.checklist.update({ where: { id: str(f, "checklistId") }, data: { removed: true } });
  page(str(f, "id"));
}
export async function openChat(f: FormData) {
  await gate("jobs", "job.openChat", "Team-Chat eröffnen", f);
  await requireBackoffice();
  const id = str(f, "id");
  const b = await prisma.bookingRequest.findUniqueOrThrow({ where: { id }, include: { chat: true } });
  const ch = b.chat ?? (await prisma.chatChannel.create({ data: { bookingId: id, name: `#${b.number} ${b.eventName}` } }));
  redirect(`/app/chat/${ch.id}`);
}

// ---------- Allgemeines ----------
export async function setOwnerTeam(f: FormData) {
  await gate("jobs", "job.setOwnerTeam", "Bearbeiter/Team ändern", f);
  const u = await requireBackoffice();
  const id = str(f, "id");
  const old = await prisma.bookingRequest.findUniqueOrThrow({ where: { id }, include: { owner: true, team: true } });
  const ownerId = opt(f, "ownerId");
  const teamId = opt(f, "teamId");
  const b = await prisma.bookingRequest.update({ where: { id }, data: { ownerId, teamId }, include: { owner: true, team: true } });
  if (old.ownerId !== ownerId) await prisma.bookingEvent.create({ data: { bookingId: id, actor: u.name, text: `Bearbeiter: ${b.owner?.name ?? "–"}` } });
  if (old.teamId !== teamId) await prisma.bookingEvent.create({ data: { bookingId: id, actor: u.name, text: `Team: ${b.team?.name ?? "–"}` } });
  // Neues Team: Kameras & Co. mit den Geräten von dessen Standort besetzen
  if (old.teamId !== teamId) await runApproved(() => matchTeamDevices(id));
  page(id);
}

export async function updateBasics(f: FormData) {
  await gate("jobs", "job.updateBasics", "Allgemeine Angaben ändern", f);
  await requireBackoffice();
  const id = str(f, "id");
  // Serien der Anfrage und der einzelnen Tage zusammenhalten
  const codes = f.getAll("seriesCodes").map(String);
  const before = await prisma.bookingRequest.findUniqueOrThrow({ where: { id }, select: { series: { select: { series: { select: { code: true } } } }, days: { select: { id: true, seriesCodes: true } } } });
  const added = codes.filter((c) => !before.series.some((s) => s.series.code === c));
  if (before.days.some((d) => d.seriesCodes.length))
    await prisma.$transaction(before.days.map((d) => prisma.bookingDay.update({ where: { id: d.id }, data: { seriesCodes: [...new Set([...d.seriesCodes.filter((c) => codes.includes(c)), ...added])] } })));
  const visitors = parseInt(str(f, "expectedVisitors"), 10);
  await prisma.bookingRequest.update({
    where: { id },
    data: {
      eventName: str(f, "eventName"),
      organizer: str(f, "organizer"),
      contactName: str(f, "contactName"),
      contactEmail: str(f, "contactEmail"),
      contactPhone: opt(f, "contactPhone"),
      // Ältere offene Seiten schicken diese Felder nicht mit, dann bleibt alles, wie es ist
      ...(f.has("billingName") ? {
        billingName: opt(f, "billingName"), billingStreet: opt(f, "billingStreet"), billingZip: opt(f, "billingZip"), billingCity: opt(f, "billingCity"), billingCountry: opt(f, "billingCountry"), vatId: opt(f, "vatId"),
        billingContactName: opt(f, "billingContactName"), billingContactEmail: opt(f, "billingContactEmail"), billingContactPhone: opt(f, "billingContactPhone"),
        extraContacts: extraContacts(f),
      } : {}),
      eventLocation: str(f, "eventLocation"),
      expectedVisitors: Number.isFinite(visitors) ? visitors : null,
      classes: str(f, "classes"),
      otherSeries: opt(f, "otherSeries"),
      catering: opt(f, "catering"),
      accommodation: opt(f, "accommodation"),
      internet: opt(f, "internet"),
      notes: opt(f, "notes"),
      perspectives: parseInt(str(f, "perspectives"), 10) || null,
      speakers: Number.isFinite(parseInt(str(f, "speakers"), 10)) ? parseInt(str(f, "speakers"), 10) : null,
      series: { deleteMany: {}, create: (await prisma.series.findMany({ where: { code: { in: codes } } })).map((s) => ({ seriesId: s.id })) },
    },
  });
  await log(id, "Allgemeine Angaben bearbeitet");
  page(id);
}

export async function saveDay(f: FormData) {
  await gate("jobs", "job.saveDay", "VA-Tag speichern", f);
  await requireBackoffice();
  const id = str(f, "id");
  const dayId = str(f, "dayId");
  const date = str(f, "date");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
  const data = { date: new Date(date + "T00:00:00Z"), startTime: str(f, "startTime") || "09:00", endTime: str(f, "endTime") || "18:00", note: opt(f, "note") };
  const b = await prisma.bookingRequest.findUniqueOrThrow({ where: { id }, select: { series: { select: { series: { select: { code: true } } } }, days: { select: { seriesCodes: true } } } });
  // Bisher galt eine gemeinsame Auswahl für alle Tage: erst auf die Tage übertragen, dann diesen Tag ändern
  if (!b.days.some((d) => d.seriesCodes.length)) await prisma.bookingDay.updateMany({ where: { bookingId: id }, data: { seriesCodes: b.series.map((s) => s.series.code) } });
  const seriesCodes = f.getAll("daySeries").map(String);
  if (dayId) await prisma.bookingDay.update({ where: { id: dayId }, data: { ...data, seriesCodes } });
  else {
    await prisma.bookingDay.create({ data: { ...data, seriesCodes, bookingId: id } });
    await log(id, `VA-Tag ${date} hinzugefügt`);
  }
  await syncSeries(id);
  page(id);
}
/** Serien der Anfrage = alle Serien, die an irgendeinem Tag gefahren werden. */
async function syncSeries(bookingId: string) {
  const days = await prisma.bookingDay.findMany({ where: { bookingId }, select: { seriesCodes: true } });
  const series = await prisma.series.findMany({ where: { code: { in: days.flatMap((d) => d.seriesCodes) } }, select: { id: true } });
  await prisma.bookingRequest.update({ where: { id: bookingId }, data: { series: { deleteMany: {}, create: series.map((s) => ({ seriesId: s.id })) } } });
}
/** Zusätzliche Zeit (Treffpunkt, Abfahrt, Aufbau, Start, Abbau …). Erscheint in der Team-App und im Kalender-Abo. */
export async function saveTime(f: FormData) {
  await gate("jobs", "job.saveTime", "Zeit speichern", f);
  await requireBackoffice();
  const id = str(f, "id");
  const date = str(f, "date");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !str(f, "time")) return;
  const data = { label: str(f, "label") || "Termin", date: new Date(date + "T00:00:00Z"), time: str(f, "time"), endTime: opt(f, "endTime"), note: opt(f, "note") };
  const timeId = str(f, "timeId");
  if (timeId) await prisma.bookingTime.update({ where: { id: timeId }, data });
  else await prisma.bookingTime.create({ data: { ...data, bookingId: id } });
  // Team informieren (nur zugesagte Leute)
  const staff = await prisma.staffRequest.findMany({ where: { bookingId: id, status: "ZUGESAGT" }, select: { userId: true } });
  await sendPush(staff.map((x) => x.userId), { title: `${timeId ? "Zeit geändert" : "Neue Zeit"}: ${data.label}`, body: `${data.date.toLocaleDateString("de-DE", { timeZone: "UTC" })} ${data.time}${data.endTime ? `–${data.endTime}` : ""} Uhr`, url: `/app/projekt/${id}`, tag: `zeit-${id}` }).catch(() => null);
  page(id);
  revalidatePath(`/app/projekt/${id}`);
}
export async function deleteTime(f: FormData) {
  await gate("jobs", "job.deleteTime", "Zeit löschen", f);
  await requireBackoffice();
  await prisma.bookingTime.delete({ where: { id: str(f, "timeId") } });
  page(str(f, "id"));
}
export async function deleteDay(f: FormData) {
  await gate("jobs", "job.deleteDay", "VA-Tag löschen", f);
  await requireBackoffice();
  const id = str(f, "id");
  const d = await prisma.bookingDay.delete({ where: { id: str(f, "dayId") } });
  if (d.seriesCodes.length) await syncSeries(id);
  await log(id, `VA-Tag ${d.date.toISOString().slice(0, 10)} entfernt`);
  page(id);
}

export async function createInternalRequest(f: FormData) {
  await gate("jobs", "job.createInternalRequest", "Neue Anfrage anlegen", f);
  const user = await requireBackoffice();
  const g = (k: string) => String(f.get(k) ?? "");
  const parsed = quickSchema.safeParse({
    organizer: g("organizer"), contactName: g("contactName"), contactEmail: g("contactEmail"), contactPhone: g("contactPhone"),
    eventName: g("eventName"), eventLocation: g("eventLocation"), dateFrom: g("dateFrom"), dateTo: g("dateTo"),
    seriesCodes: f.getAll("seriesCodes").map(String), notes: g("notes"),
  });
  if (!parsed.success) redirect(`/backoffice/schnellanfrage?fehler=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Angaben prüfen")}`);
  const b = await createQuickRequest(parsed.data, "INTERN", user.name, f.get("quick") ? "SCHNELLANFRAGE" : "ANFRAGE");
  const templateId = opt(f, "eventTemplateId");
  if (templateId) await applyEventTemplate(b.id, templateId, user.name);
  redirect(`/backoffice/anfragen/${b.id}`);
}

/** Dokument (AB, Lieferschein, Packliste, Zumietanfrage) aus dem aktuellen Stand des Jobs erzeugen. */
export async function createDocument(f: FormData) {
  await gate("jobs", "job.createDocument", "Dokument erstellen", f);
  const user = await requireBackoffice();
  const id = str(f, "id");
  const type = str(f, "type");
  if (!DOC_TYPES[type]) return;
  const supplierId = type === "ZUMIETANFRAGE" ? opt(f, "supplierId") : null;
  const data = await snapshot(id, type, supplierId);
  const doc = await prisma.document.create({
    data: { bookingId: id, type, title: `${DOC_TYPES[type]} ${data.job.eventName}`, note: opt(f, "note"), data: data as unknown as Prisma.InputJsonValue, supplierId, createdBy: user.name },
  });
  await log(id, `${DOC_TYPES[type]} D-${doc.number} erstellt${data.supplier ? ` (an ${data.supplier.name})` : ""}`);
  // Zumietanfrage: Positionen ohne Lieferant gelten jetzt als bei diesem Lieferanten angefragt
  if (type === "ZUMIETANFRAGE" && supplierId) await prisma.jobPosition.updateMany({ where: { bookingId: id, rentIn: true, OR: [{ supplierId: null }, { supplierId }], NOT: { rentStatus: "BESTAETIGT" } }, data: { supplierId, rentStatus: "ANGEFRAGT" } });
  redirect(`/backoffice/dokumente/${doc.id}`);
}

/** Angebot als weitere Variante kopieren (z. B. kleines und großes Paket zur Auswahl). */
export async function duplicateOffer(f: FormData) {
  await gate("angebote", "job.duplicateOffer", "Angebotsvariante anlegen", f);
  await requireBackoffice();
  const o = await prisma.offer.findUniqueOrThrow({ where: { id: str(f, "offerId") }, include: { items: true } });
  const siblings = await prisma.offer.findMany({ where: { bookingId: o.bookingId }, select: { variant: true } });
  const used = new Set(siblings.map((x) => x.variant).filter(Boolean));
  if (!o.variant) { await prisma.offer.update({ where: { id: o.id }, data: { variant: "A" } }); used.add("A"); }
  const next = "ABCDEFGH".split("").find((c) => !used.has(c)) ?? "X";
  const copy = await prisma.offer.create({
    data: {
      bookingId: o.bookingId, title: o.title, intro: o.intro, outro: o.outro, vatRate: o.vatRate, validUntil: o.validUntil, variant: next, summary: o.summary, folderHidden: o.folderHidden,
      items: { create: o.items.map(({ id: _i, offerId: _o, ...it }) => { void _i; void _o; return it; }) },
    },
  });
  await log(o.bookingId, `Angebot A-${copy.number} als Variante ${next} von A-${o.number} angelegt`);
  redirect(`/backoffice/angebote/${copy.id}`);
}

/** Online-Link für den Kunden erzeugen; Angebot gilt dann als versendet. */
export async function shareOffer(f: FormData) {
  await gate("angebote", "job.shareOffer", "Angebot online freigeben", f);
  await requireBackoffice();
  const o = await prisma.offer.findUniqueOrThrow({ where: { id: str(f, "offerId") } });
  const token = o.publicToken ?? (await import("node:crypto")).randomBytes(18).toString("base64url");
  await prisma.offer.update({ where: { id: o.id }, data: { publicToken: token, status: o.status === "ENTWURF" ? "VERSENDET" : o.status } });
  await ensurePortal(o.bookingId); // Mappe und Mail verweisen auf das Kundenportal
  if (o.status === "ENTWURF") await offerFollowUp(o.id, (await requireBackoffice()).name);
  if (!o.publicToken) await log(o.bookingId, `Angebot A-${o.number} online freigegeben`);
  revalidatePath(`/backoffice/angebote/${o.id}`);
  if (str(f, "next") === "mail") redirect(`/backoffice/angebote/${o.id}/mappe/druck?mail=1`);
}
