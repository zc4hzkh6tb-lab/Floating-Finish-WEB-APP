import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { prisma } from "./db";
import { noticeDue } from "./noticeDb";
import { PATH_HEADER, SESSION_COOKIE, verifySession, type Role } from "./session";

/** Aktueller Nutzer aus Cookie + Datenbank (deaktivierte Nutzer gelten als abgemeldet). */
export const currentUser = cache(async () => {
  const s = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!s) return null;
  const user = await prisma.user.findUnique({ where: { id: s.uid } });
  return user?.active && user.loginEnabled && user.username ? user : null;
});

/** Angemeldeter Nutzer. In der Team-App geht es ohne bestätigten Hinweis nicht weiter, das gilt für alle Seiten und Aktionen unter /app. */
export async function requireUser(roles?: Role[]) {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (roles && !roles.includes(user.role)) redirect(user.role === "TEAM" ? "/app" : "/backoffice/kein-zugriff");
  const path = (await headers()).get(PATH_HEADER) ?? "";
  if (/^\/app([/?]|$)/.test(path) && (await noticeDue(user))) redirect(`/hinweis?next=${encodeURIComponent(path)}`);
  return user;
}

export const requireBackoffice = () => requireUser(["ADMIN", "PLANUNG"]);
export const requireAdmin = () => requireUser(["ADMIN"]);
