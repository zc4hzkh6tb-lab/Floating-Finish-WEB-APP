"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireBackoffice } from "@/lib/auth";
import { FOLDER_PARTS, MAX_SUMMARY, type PartKey } from "@/lib/folder";
import { suggestNeeds } from "@/lib/folderDb";
import { gate } from "@/lib/gate";
import { NEED_AREAS } from "@/lib/needs";

const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const show = () => revalidatePath("/backoffice/angebote/[id]/mappe", "page");
const areaOf = (f: FormData) => (Object.hasOwn(NEED_AREAS, str(f, "area")) ? str(f, "area") : "SONSTIGES");

/** Kurztext und sichtbare Teile der Mappe zu einem Angebot. */
export async function saveFolder(f: FormData) {
  await gate("angebote", "folder.saveFolder", "Auftraggebermappe ändern", f);
  await requireBackoffice();
  const shown = new Set(f.getAll("part").map(String));
  await prisma.offer.update({
    where: { id: str(f, "offerId") },
    data: { summary: str(f, "summary", MAX_SUMMARY) || null, folderHidden: (Object.keys(FOLDER_PARTS) as PartKey[]).filter((k) => k !== "angebot" && !shown.has(k)) },
  });
  show();
}

export async function addSuggestedNeeds(f: FormData) {
  await gate("jobs", "folder.addSuggestedNeeds", "Beistellungen aus Vorlagen übernehmen", f);
  await requireBackoffice();
  await suggestNeeds(str(f, "bookingId"));
  show();
}
export async function saveNeed(f: FormData) {
  await gate("jobs", "folder.saveNeed", "Beistellung speichern", f);
  await requireBackoffice();
  const bookingId = str(f, "bookingId");
  const data = { area: areaOf(f), name: str(f, "name"), amount: str(f, "amount") || null, place: str(f, "place") || null };
  if (!data.name) return;
  const id = str(f, "needId");
  if (id) await prisma.jobNeed.updateMany({ where: { id, bookingId }, data });
  else {
    const max = await prisma.jobNeed.aggregate({ where: { bookingId }, _max: { sortOrder: true } });
    await prisma.jobNeed.create({ data: { ...data, bookingId, sortOrder: (max._max.sortOrder ?? 0) + 1 } });
  }
  show();
}
export async function deleteNeed(f: FormData) {
  await gate("jobs", "folder.deleteNeed", "Beistellung entfernen", f);
  await requireBackoffice();
  await prisma.jobNeed.deleteMany({ where: { id: str(f, "needId"), bookingId: str(f, "bookingId") } });
  show();
}
/** Welche Pläne des Jobs der Kunde in der Mappe sieht. */
export async function setCustomerPlans(f: FormData) {
  await gate("jobs", "folder.setCustomerPlans", "Pläne für den Kunden freigeben", f);
  await requireBackoffice();
  const bookingId = str(f, "bookingId");
  const ids = f.getAll("plan").map(String);
  await prisma.$transaction([
    prisma.plan.updateMany({ where: { bookingId, id: { in: ids } }, data: { visibleToCustomer: true } }),
    prisma.plan.updateMany({ where: { bookingId, id: { notIn: ids } }, data: { visibleToCustomer: false } }),
  ]);
  show();
}
