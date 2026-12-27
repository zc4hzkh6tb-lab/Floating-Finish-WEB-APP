"use server";

import { gate } from "@/lib/gate";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireBackoffice } from "@/lib/auth";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const opt = (f: FormData, k: string) => str(f, k) || null;
const ids = (f: FormData, k: string) => f.getAll(k).map((v) => ({ id: String(v) }));

export async function savePerson(f: FormData) {
  await gate("personal", "personal.savePerson", "Personalakte ändern", f);
  await requireBackoffice();
  const id = str(f, "id");
  const rate = parseFloat(str(f, "dayRate").replace(",", "."));
  await prisma.user.update({
    where: { id },
    data: {
      name: str(f, "name") || undefined,
      email: opt(f, "email"),
      phone: opt(f, "phone"),
      street: opt(f, "street"),
      zip: opt(f, "zip"),
      city: opt(f, "city"),
      country: opt(f, "country"),
      birthDate: str(f, "birthDate") ? new Date(str(f, "birthDate") + "T00:00:00Z") : null,
      emergencyContact: opt(f, "emergencyContact"),
      employment: opt(f, "employment"),
      dayRate: Number.isFinite(rate) ? rate : null,
      skills: opt(f, "skills"),
      bio: opt(f, "bio"),
      internalNotes: opt(f, "internalNotes"),
      position: opt(f, "position"),
      positions: { set: ids(f, "positions") },
      qualifications: { set: ids(f, "qualifications") },
      licenses: { set: ids(f, "licenses") },
    },
  });
  revalidatePath("/backoffice/personal");
  revalidatePath(`/backoffice/personal/${id}`);
}

export async function saveTeam(f: FormData) {
  await gate("personal", "personal.saveTeam", "Kamerateam speichern", f);
  await requireBackoffice();
  const id = String(f.get("id") ?? "");
  const data = {
    name: String(f.get("name") ?? "").trim(),
    color: String(f.get("color") || "#0ea5e9"),
    base: String(f.get("base") ?? "").trim() || null,
    ...(f.has("siteId") ? { siteId: String(f.get("siteId")) || null } : {}),
    notes: String(f.get("notes") ?? "").trim() || null,
    sortOrder: parseInt(String(f.get("sortOrder") ?? "0"), 10) || 0,
  };
  if (!data.name) return;
  const members = f.getAll("members").map((m) => ({ id: String(m) }));
  if (id) await prisma.crewTeam.update({ where: { id }, data: { ...data, active: f.get("active") === "on", members: { set: members } } });
  else await prisma.crewTeam.create({ data: { ...data, members: { connect: members } } }).catch(() => null);
  revalidatePath("/backoffice/teams");
}
export async function deleteTeam(f: FormData) {
  await gate("personal", "personal.deleteTeam", "Kamerateam löschen", f);
  await requireBackoffice();
  await prisma.crewTeam.delete({ where: { id: String(f.get("id")) } });
  revalidatePath("/backoffice/teams");
}

/** Person ohne Zugang anlegen. Einen Zugang vergibt nur ein Systemadmin unter „Nutzer & Zugänge“. */
export async function createPerson(f: FormData) {
  await gate("personal", "personal.createPerson", "Person anlegen", f);
  await requireBackoffice();
  const name = str(f, "name");
  if (!name) return;
  const p = await prisma.user.create({ data: { name, city: opt(f, "city"), phone: opt(f, "phone"), email: opt(f, "email"), role: "TEAM", mustChangePassword: false } });
  revalidatePath("/backoffice/personal");
  redirect(`/backoffice/personal/${p.id}`);
}
