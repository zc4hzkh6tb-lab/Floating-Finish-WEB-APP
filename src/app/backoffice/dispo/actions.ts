"use server";

import { gate } from "@/lib/gate";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireBackoffice } from "@/lib/auth";

export async function saveBoard(f: FormData) {
  await gate("material", "dispo.saveBoard", "Dispo-Board speichern", f);
  const user = await requireBackoffice();
  const id = String(f.get("id") ?? "");
  const data = {
    name: String(f.get("name") ?? "").trim() || "Board",
    ownerId: f.get("private") === "on" ? user.id : null,
    articleIds: f.getAll("articleIds").map(String),
    categoryIds: f.getAll("categoryIds").map(String),
    sortOrder: parseInt(String(f.get("sortOrder") ?? "0"), 10) || 0,
  };
  const b = id ? await prisma.dispoBoard.update({ where: { id }, data }) : await prisma.dispoBoard.create({ data });
  revalidatePath("/backoffice/dispo");
  redirect(`/backoffice/dispo?board=${b.id}`);
}

export async function deleteBoard(f: FormData) {
  await gate("material", "dispo.deleteBoard", "Dispo-Board löschen", f);
  await requireBackoffice();
  await prisma.dispoBoard.delete({ where: { id: String(f.get("id")) } });
  redirect("/backoffice/dispo");
}
