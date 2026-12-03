"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Prisma, Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { AREAS, LEVELS } from "@/lib/perms";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const opt = (f: FormData, k: string) => str(f, k) || null;
const role = (f: FormData) => (["ADMIN", "PLANUNG", "TEAM"].includes(str(f, "role")) ? str(f, "role") : "TEAM") as Role;
const cleanName = (s: string) => s.toLowerCase().replace(/\s+/g, "");
const done = (path: string) => {
  revalidatePath("/backoffice", "layout");
  redirect(path);
};

/** Zugang anlegen: für eine bestehende Person aus dem Personal oder für eine neue Person. */
export async function createAccess(f: FormData) {
  await requireAdmin();
  const username = cleanName(str(f, "username"));
  const password = String(f.get("password") ?? "");
  if (!username || password.length < 8) redirect("/backoffice/nutzer?tab=neu&fehler=Benutzername und Passwort (min. 8 Zeichen) angeben");
  const taken = await prisma.user.findUnique({ where: { username } });
  if (taken) redirect("/backoffice/nutzer?tab=neu&fehler=Benutzername ist schon vergeben");
  const r = role(f);
  const data = {
    username,
    passwordHash: await bcrypt.hash(password, 10),
    mustChangePassword: true,
    loginEnabled: true,
    role: r,
    accessRoleId: r === "PLANUNG" ? opt(f, "accessRoleId") : null,
  };
  const personId = str(f, "personId");
  let id: string;
  if (personId) {
    id = (await prisma.user.update({ where: { id: personId }, data })).id;
  } else {
    if (!str(f, "name")) redirect("/backoffice/nutzer?tab=neu&fehler=Person auswählen oder Namen eingeben");
    id = (await prisma.user.create({ data: { ...data, name: str(f, "name"), email: opt(f, "email"), phone: opt(f, "phone") } })).id;
  }
  done(`/backoffice/nutzer/${id}`);
}

export async function updateAccess(f: FormData) {
  const me = await requireAdmin();
  const id = str(f, "id");
  const self = id === me.id;
  const r = self ? "ADMIN" : role(f);
  const username = cleanName(str(f, "username"));
  if (username) {
    const other = await prisma.user.findUnique({ where: { username } });
    if (other && other.id !== id) redirect(`/backoffice/nutzer/${id}?fehler=Benutzername ist schon vergeben`);
  }
  await prisma.user.update({
    where: { id },
    data: {
      ...(username ? { username } : {}),
      role: r,
      accessRoleId: r === "PLANUNG" ? opt(f, "accessRoleId") : null,
      loginEnabled: self ? true : f.get("loginEnabled") === "on",
    },
  });
  done(`/backoffice/nutzer/${id}`);
}

export async function resetPassword(f: FormData) {
  await requireAdmin();
  const id = str(f, "id");
  const password = String(f.get("password") ?? "");
  if (password.length < 8) redirect(`/backoffice/nutzer/${id}?fehler=Passwort mindestens 8 Zeichen`);
  await prisma.user.update({ where: { id }, data: { passwordHash: await bcrypt.hash(password, 10), mustChangePassword: true } });
  done(`/backoffice/nutzer/${id}`);
}

/** Zugang entfernen: Die Person bleibt im Personal, kann sich aber nicht mehr anmelden. */
export async function removeAccess(f: FormData) {
  const me = await requireAdmin();
  const id = str(f, "id");
  if (id === me.id) return;
  await prisma.user.update({ where: { id }, data: { username: null, passwordHash: null, role: "TEAM", accessRoleId: null } });
  done("/backoffice/nutzer");
}

export async function saveAccessRole(f: FormData) {
  await requireAdmin();
  const id = str(f, "id");
  const perms = Object.fromEntries(AREAS.map(([k]) => [k, (LEVELS as readonly string[]).includes(str(f, `p_${k}`)) ? str(f, `p_${k}`) : "NONE"])) as Prisma.InputJsonValue;
  const data = { name: str(f, "name"), description: opt(f, "description"), perms, sortOrder: parseInt(str(f, "sortOrder"), 10) || 0 };
  if (!data.name) return;
  if (id) await prisma.accessRole.update({ where: { id }, data });
  else await prisma.accessRole.create({ data }).catch(() => null);
  done("/backoffice/nutzer?tab=rollen");
}

export async function deleteAccessRole(f: FormData) {
  await requireAdmin();
  await prisma.accessRole.delete({ where: { id: str(f, "id") } });
  done("/backoffice/nutzer?tab=rollen");
}
