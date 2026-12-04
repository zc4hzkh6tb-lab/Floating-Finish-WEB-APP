"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { canSeeBooking } from "@/lib/access";
import { TECH_ITEMS } from "@/lib/show";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => { const v = parseFloat(str(f, k).replace(",", ".")); return Number.isFinite(v) ? v : null; };

/** Regie hakt Punkte im Sendeablauf ab (Team-App und Backoffice). */
export async function toggleRundownDone(f: FormData) {
  const u = await requireUser();
  const item = await prisma.rundownItem.findUnique({ where: { id: str(f, "itemId") } });
  if (!item || !(await canSeeBooking(u, item.bookingId))) return;
  await prisma.rundownItem.update({ where: { id: item.id }, data: { done: !item.done } });
  revalidatePath(`/app/projekt/${item.bookingId}/ablauf`);
  revalidatePath(`/backoffice/anfragen/${item.bookingId}`);
}

/** Technik-Check vor Ort speichern (Messwerte + Checkliste). */
export async function saveTechCheck(f: FormData) {
  const u = await requireUser();
  const bookingId = str(f, "bookingId");
  if (!(await canSeeBooking(u, bookingId))) return;
  const items = TECH_ITEMS.map((label, i) => ({ label, ok: f.get(`item${i}`) === "on" }));
  await prisma.techCheck.create({
    data: { bookingId, by: u.name, uploadMbps: num(f, "uploadMbps"), downloadMbps: num(f, "downloadMbps"), pingMs: num(f, "pingMs"), connection: str(f, "connection") || null, notes: str(f, "notes") || null, items: items as unknown as Prisma.InputJsonValue },
  });
  await prisma.bookingEvent.create({ data: { bookingId, text: `Technik-Check gespeichert (${items.filter((x) => x.ok).length}/${items.length} ok)`, actor: u.name } });
  revalidatePath(`/backoffice/anfragen/${bookingId}`);
  redirect(`${str(f, "back") || `/app/projekt/${bookingId}`}?gespeichert=1`);
}
