"use server";

import { gate } from "@/lib/gate";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireBackoffice } from "@/lib/auth";

const FIELDS = [
  "name", "contactName", "email", "phone", "street", "zip", "city", "country", "vatId", "notes",
  "customerNo", "billingName", "billingEmail", "website", "paymentTerms",
  "eventLocationId", "eventName", "eventMonth", "eventContactName", "eventContactPhone", "eventAccess", "eventNotes",
] as const;

export async function saveOrganizer(f: FormData) {
  await gate("kontakte", "veranstalter.saveOrganizer", "Veranstalter speichern", f);
  await requireBackoffice();
  const id = String(f.get("id") ?? "");
  const data: Record<string, string | null | boolean | number> = {};
  for (const k of FIELDS) if (f.has(k)) data[k] = String(f.get(k) ?? "").trim() || null;
  if (f.has("discount")) data.discount = Math.min(100, Math.max(0, parseFloat(String(f.get("discount")).replace(",", ".")) || 0));
  if (f.has("active")) data.active = f.get("active") === "on";
  else if (id && f.has("_hasActive")) data.active = false;
  if (!id) {
    if (!data.name) return;
    const o = await prisma.organizer.create({ data: { ...(data as Record<string, string | null>), name: String(data.name) } as never });
    redirect(`/backoffice/veranstalter/${o.id}`);
  }
  if (data.name === null) delete data.name;
  await prisma.organizer.update({ where: { id }, data });
  revalidatePath(`/backoffice/veranstalter/${id}`);
  revalidatePath("/backoffice/veranstalter");
}
