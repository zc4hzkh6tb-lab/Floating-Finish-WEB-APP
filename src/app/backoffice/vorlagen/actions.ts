"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { gate } from "@/lib/gate";
import { requireBackoffice } from "@/lib/auth";
import { applyEventTemplate, TIME_ANCHORS } from "@/lib/eventTemplates";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const opt = (f: FormData, k: string) => str(f, k) || null;
const int = (f: FormData, k: string) => { const v = parseInt(str(f, k), 10); return Number.isFinite(v) ? v : null; };
const ids = (f: FormData, k: string) => f.getAll(k).map((id) => ({ id: String(id) }));
const done = (id: string) => { revalidatePath("/backoffice/vorlagen"); revalidatePath(`/backoffice/vorlagen/${id}`); };

export async function createEventTemplate(f: FormData) {
  await gate("plaene", "template.createEventTemplate", "Event-Vorlage anlegen", f);
  await requireBackoffice();
  const name = str(f, "name");
  if (!name) return;
  const rigId = opt(f, "rigId");
  // Gibt es genau ein Paket mit dieser Anlage, wird es gleich eingetragen
  const packages = rigId ? await prisma.package.findMany({ where: { rigId, active: true }, select: { id: true }, take: 2 }) : [];
  const t = await prisma.eventTemplate.create({ data: { name, rigId, packageId: packages.length === 1 ? packages[0].id : null } });
  redirect(`/backoffice/vorlagen/${t.id}`);
}

export async function saveEventTemplate(f: FormData) {
  await gate("plaene", "template.saveEventTemplate", "Event-Vorlage speichern", f);
  await requireBackoffice();
  const id = str(f, "id");
  const name = str(f, "name");
  if (!name) return;
  await prisma.eventTemplate.update({
    where: { id },
    data: {
      name, description: opt(f, "description"), rigId: opt(f, "rigId"), packageId: opt(f, "packageId"), perspectives: int(f, "perspectives"), speakers: int(f, "speakers"),
      sortOrder: int(f, "sortOrder") ?? 0, active: f.get("active") === "on",
      addons: { set: ids(f, "addonIds") }, checklists: { set: ids(f, "checklistIds") }, plans: { set: ids(f, "planIds") },
    },
  });
  done(id);
}

export async function duplicateEventTemplate(f: FormData) {
  await gate("plaene", "template.duplicateEventTemplate", "Event-Vorlage kopieren", f);
  await requireBackoffice();
  const t = await prisma.eventTemplate.findUniqueOrThrow({ where: { id: str(f, "id") }, include: { addons: true, checklists: true, plans: true, times: true, items: true } });
  const link = (l: { id: string }[]) => ({ connect: l.map(({ id }) => ({ id })) });
  const copy = await prisma.eventTemplate.create({
    data: {
      name: `${t.name} (Kopie)`, description: t.description, rigId: t.rigId, packageId: t.packageId, perspectives: t.perspectives, speakers: t.speakers, sortOrder: t.sortOrder, active: t.active,
      addons: link(t.addons), checklists: link(t.checklists), plans: link(t.plans),
      times: { create: t.times.map(({ label, anchor, dayOffset, time, endTime, note }) => ({ label, anchor, dayOffset, time, endTime, note })) },
      items: { create: t.items.map(({ articleId, quantity }) => ({ articleId, quantity })) },
    },
  });
  redirect(`/backoffice/vorlagen/${copy.id}`);
}

export async function deleteEventTemplate(f: FormData) {
  await gate("plaene", "template.deleteEventTemplate", "Event-Vorlage löschen", f);
  await requireBackoffice();
  await prisma.eventTemplate.delete({ where: { id: str(f, "id") } });
  redirect("/backoffice/vorlagen");
}

export async function saveTemplateTime(f: FormData) {
  await gate("plaene", "template.saveTemplateTime", "Zeit der Event-Vorlage speichern", f);
  await requireBackoffice();
  const templateId = str(f, "id");
  const time = str(f, "time");
  if (!/^\d{2}:\d{2}$/.test(time)) return;
  const anchor = str(f, "anchor");
  const data = { label: str(f, "label") || "Termin", anchor: TIME_ANCHORS[anchor] ? anchor : "START", dayOffset: int(f, "dayOffset") ?? 0, time, endTime: opt(f, "endTime"), note: opt(f, "note") };
  const timeId = str(f, "timeId");
  if (timeId) await prisma.eventTemplateTime.update({ where: { id: timeId }, data });
  else await prisma.eventTemplateTime.create({ data: { ...data, templateId } });
  done(templateId);
}
export async function deleteTemplateTime(f: FormData) {
  await gate("plaene", "template.deleteTemplateTime", "Zeit der Event-Vorlage löschen", f);
  await requireBackoffice();
  await prisma.eventTemplateTime.delete({ where: { id: str(f, "timeId") } });
  done(str(f, "id"));
}

export async function saveTemplateItem(f: FormData) {
  await gate("plaene", "template.saveTemplateItem", "Zusatzmaterial der Event-Vorlage speichern", f);
  await requireBackoffice();
  const templateId = str(f, "id");
  const articleId = str(f, "articleId");
  if (!articleId) return;
  const quantity = Math.max(1, int(f, "quantity") ?? 1);
  await prisma.eventTemplateItem.upsert({ where: { templateId_articleId: { templateId, articleId } }, update: { quantity }, create: { templateId, articleId, quantity } });
  done(templateId);
}
export async function deleteTemplateItem(f: FormData) {
  await gate("plaene", "template.deleteTemplateItem", "Zusatzmaterial der Event-Vorlage entfernen", f);
  await requireBackoffice();
  await prisma.eventTemplateItem.delete({ where: { id: str(f, "itemId") } });
  done(str(f, "id"));
}

/** Vorlage im Job auswählen und übernehmen. */
export async function applyTemplateToJob(f: FormData) {
  await gate("jobs", "template.applyTemplateToJob", "Event-Vorlage in Job übernehmen", f);
  const user = await requireBackoffice();
  const id = str(f, "id");
  const templateId = str(f, "eventTemplateId");
  if (!templateId) return;
  await applyEventTemplate(id, templateId, user.name, f.get("replaceSetup") === "on");
  revalidatePath(`/backoffice/anfragen/${id}`);
}
