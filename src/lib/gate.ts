import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Prisma, User } from "@prisma/client";
import { prisma } from "./db";
import { requireBackoffice } from "./auth";
import { AREA_LABEL, effectivePerms, rank, type Area, type Level, type Perms } from "./perms";

const approved = new AsyncLocalStorage<boolean>();
/** Führt eine genehmigte Änderung aus, ohne erneut nach Rechten zu fragen. */
export const runApproved = <T>(fn: () => Promise<T>) => approved.run(true, fn);

/** Läuft gerade eine genehmigte Änderung? Dann müssen Fehler geworfen werden, damit der Admin sie sieht. */
export const inApproval = () => approved.getStore() === true;

export async function permsOf(u: User): Promise<Perms> {
  if (u.role !== "PLANUNG" || !u.accessRoleId) return effectivePerms(u.role);
  const r = await prisma.accessRole.findUnique({ where: { id: u.accessRoleId } });
  return effectivePerms(u.role, r?.perms ?? {});
}

/** Bilder gehören zu Kundenseiten (Buchungstool), Werbeflächen und Dokumenten (Einstellungen). */
export async function mayUseImages(u: User, levels: Level[]) {
  if (u.role === "TEAM") return false;
  const p = await permsOf(u);
  return levels.includes(p.buchungstool) || levels.includes(p.werbung) || levels.includes(p.einstellungen);
}

/** Seite nur mit mindestens Leserecht im Bereich. */
export async function requireArea(area: Area, min: Level = "VIEW") {
  const user = await requireBackoffice();
  const perms = await permsOf(user);
  if (rank(perms[area]) < rank(min)) redirect(`/backoffice/kein-zugriff?bereich=${area}`);
  return { user, perms, level: perms[area] };
}

async function backUrl(hint: string) {
  const ref = (await headers()).get("referer");
  let path = "/backoffice";
  try {
    if (ref) {
      const u = new URL(ref);
      u.searchParams.delete("hinweis");
      u.searchParams.set("hinweis", hint);
      path = u.pathname + u.search;
    }
  } catch {}
  return path;
}

function serialize(args: unknown[]) {
  return args.map((a) => {
    if (a instanceof FormData) {
      const entries: [string, string][] = [];
      for (const [k, v] of a.entries()) {
        if (k.startsWith("$ACTION")) continue;
        if (typeof v !== "string") {
          if (v.size > 0) throw new Error("FILE");
          continue;
        }
        entries.push([k, v]);
      }
      return { __fd: entries };
    }
    return a;
  });
}

export function deserialize(payload: unknown): unknown[] {
  return (payload as unknown[]).map((a) => {
    if (a && typeof a === "object" && "__fd" in a) {
      const fd = new FormData();
      for (const [k, v] of (a as { __fd: [string, string][] }).__fd) fd.append(k, v);
      return fd;
    }
    return a;
  });
}

const SKIP = new Set(["id", "bookingId", "offerId", "itemId", "dayId", "_entity", "planId"]);
function summarize(args: unknown[]) {
  const fd = args.find((a) => a instanceof FormData) as FormData | undefined;
  if (!fd) return null;
  const parts: string[] = [];
  for (const [k, v] of fd.entries()) if (typeof v === "string" && v && !k.startsWith("$ACTION") && !SKIP.has(k)) parts.push(`${k}: ${v.length > 80 ? v.slice(0, 80) + "…" : v}`);
  return parts.join(" · ").slice(0, 1500) || null;
}

/**
 * Rechteprüfung am Anfang jeder ändernden Server-Aktion.
 * bearbeiten → weiter; mit Genehmigung → wird gespeichert und später vom Admin ausgeführt; sonst → abgelehnt.
 */
export async function gate(area: Area, action: string, label: string, ...args: unknown[]) {
  if (approved.getStore()) return;
  const user = await requireBackoffice();
  const level = (await permsOf(user))[area];
  if (level === "EDIT") return;
  if (level !== "REQUEST") redirect(await backUrl("keinrecht"));
  let payload: unknown[];
  try {
    payload = serialize(args);
  } catch {
    redirect(await backUrl("keinedatei"));
  }
  const ref = (await headers()).get("referer");
  await prisma.changeRequest.create({
    data: {
      area,
      action,
      label: `${AREA_LABEL[area]}: ${label}`,
      payload: payload as Prisma.InputJsonValue,
      url: ref ? new URL(ref).pathname : null,
      summary: summarize(args),
      userId: user.id,
    },
  });
  redirect(await backUrl("eingereicht"));
}

/**
 * Einzelne Änderung zur Freigabe einreichen (z. B. Rabatt über der Grenze), unabhängig von der Rechte-Stufe.
 * Gibt false zurück, wenn keine Freigabe nötig ist (Admin oder bereits genehmigt).
 */
export async function queueApproval(area: Area, action: string, label: string, ...args: unknown[]) {
  if (approved.getStore()) return false;
  const user = await requireBackoffice();
  if (user.role === "ADMIN") return false;
  await prisma.changeRequest.create({
    data: { area, action, label: `${AREA_LABEL[area]}: ${label}`, payload: serialize(args) as Prisma.InputJsonValue, url: null, summary: label, userId: user.id },
  });
  return true;
}

/** Pläne in einem Job gehören zum Bereich Jobs, Vorlagen zum Bereich Plan-Vorlagen. */
export async function planArea(id: string): Promise<Area> {
  const plan = await prisma.plan.findUnique({ where: { id }, select: { bookingId: true } });
  return plan?.bookingId ? "jobs" : "plaene";
}
