import "server-only";
import { mkdir, open, rm, statfs } from "node:fs/promises";
import path from "node:path";
import { prisma } from "./db";
import { currentUser } from "./auth";
import { permsOf } from "./gate";
import { PORTAL_UPLOADER, portalUploadOpen } from "./portal";
import { sendPush } from "./push";

const DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads");
const KEEP_FREE = 5 * 1024 ** 3; // so viel Platz muss auf der Festplatte immer frei bleiben

export const uploadPath = (rel: string) => path.join(DIR, rel);

/** Wer lädt hoch? Kunde über den Portal-Link oder angemeldete Person mit Bearbeitungsrecht für Jobs. */
export async function uploader(bookingId: string | null, token: string | null): Promise<{ bookingId: string; name: string; portal: boolean } | null> {
  if (token) {
    const b = await prisma.bookingRequest.findUnique({ where: { portalToken: token }, select: { id: true, portalAuto: true, status: true } });
    return b && portalUploadOpen(b) && (!bookingId || bookingId === b.id) ? { bookingId: b.id, name: PORTAL_UPLOADER, portal: true } : null;
  }
  if (!bookingId) return null;
  const u = await currentUser();
  if (!u || u.role === "TEAM" || (await permsOf(u)).jobs !== "EDIT") return null;
  return { bookingId, name: u.name, portal: false };
}

export async function hasSpace(size: number) {
  await mkdir(DIR, { recursive: true });
  const s = await statfs(DIR);
  return s.bavail * s.bsize - size > KEEP_FREE;
}

export async function createFile(rel: string) {
  await mkdir(path.dirname(uploadPath(rel)), { recursive: true });
  await (await open(uploadPath(rel), "w")).close();
}

export async function writeChunk(rel: string, offset: number, data: Uint8Array) {
  const h = await open(uploadPath(rel), "r+");
  try {
    let done = 0;
    while (done < data.length) done += (await h.write(data, done, data.length - done, offset + done)).bytesWritten;
  } finally {
    await h.close();
  }
}

/** Kundendatei samt Datei auf der Festplatte löschen. */
export async function removeCustomerFile(id: string) {
  const f = await prisma.customerFile.delete({ where: { id }, select: { path: true } });
  if (f.path) await rm(uploadPath(f.path), { force: true });
}

/** Abgebrochene Uploads nach einem Tag wegräumen. */
export async function cleanupUploads() {
  const old = await prisma.customerFile.findMany({ where: { complete: false, createdAt: { lt: new Date(Date.now() - 864e5) } }, select: { id: true } });
  for (const f of old) await removeCustomerFile(f.id).catch(() => null);
}

export async function notifyOffice(bookingId: string, name: string) {
  await prisma.bookingEvent.create({ data: { bookingId, text: `Kunde hat eine Datei im Portal hochgeladen: ${name}`, actor: PORTAL_UPLOADER } });
  const [b, office] = await Promise.all([
    prisma.bookingRequest.findUniqueOrThrow({ where: { id: bookingId }, select: { number: true, eventName: true } }),
    prisma.user.findMany({ where: { active: true, role: { in: ["ADMIN", "PLANUNG"] } }, select: { id: true } }),
  ]);
  await sendPush(office.map((u) => u.id), { title: "Neue Kundendatei", body: `#${b.number} ${b.eventName}: ${name}`, url: `/backoffice/anfragen/${bookingId}?tab=sendung`, tag: `dateien-${bookingId}` }).catch(() => null);
}
