import "server-only";
import { randomBytes } from "node:crypto";
import { prisma } from "./db";

/** So steht der Kunde als Absender an seinen eigenen Dateien. */
export const PORTAL_UPLOADER = "Kunde (Portal)";

export const portalUrl = (origin: string, token: string) => `${origin}/portal/${token}`;

/**
 * Portal-Link eines Jobs, bei Bedarf wird er angelegt. null, wenn das Büro das Portal gesperrt hat.
 * auto: Link entsteht allein durch die Anfrage. Dann kann der Kunde erst hochladen, wenn das Büro reagiert hat.
 */
export async function ensurePortal(bookingId: string, auto = false): Promise<string | null> {
  await prisma.bookingRequest.updateMany({ where: { id: bookingId, portalToken: null, portalBlocked: false }, data: { portalToken: randomBytes(18).toString("base64url"), portalAuto: auto } });
  if (!auto) await prisma.bookingRequest.updateMany({ where: { id: bookingId, portalAuto: true }, data: { portalAuto: false } });
  return (await prisma.bookingRequest.findUnique({ where: { id: bookingId }, select: { portalToken: true } }))?.portalToken ?? null;
}

/** Über das öffentliche Formular soll niemand Speicherplatz bekommen, bevor das Büro die Anfrage gesehen hat. */
export const portalUploadOpen = (b: { portalAuto: boolean; status: string }) => !b.portalAuto || !["SCHNELLANFRAGE", "ANFRAGE"].includes(b.status);
