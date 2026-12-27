import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { fmtSize, MAX_FILE, MAX_FILES } from "@/lib/uploadLimits";
import { cleanupUploads, createFile, hasSpace, uploader } from "@/lib/uploads";

const schema = z.object({ token: z.string().nullish(), bookingId: z.string().nullish(), name: z.string().min(1), size: z.number().int().positive(), mime: z.string().max(200).default("") });
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Upload anmelden. Danach kommen die Stücke per PUT an /api/upload/[id]. */
export async function POST(req: Request) {
  const p = schema.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail("Ungültige Datei", 400);
  const who = await uploader(p.data.bookingId ?? null, p.data.token ?? null);
  if (!who) return fail("Kein Zugriff", 403);
  if (p.data.size > MAX_FILE) return fail(`Die Datei ist größer als ${fmtSize(MAX_FILE)}`, 413);
  await cleanupUploads();
  const [count, pending] = await Promise.all([
    prisma.customerFile.count({ where: { bookingId: who.bookingId } }),
    prisma.customerFile.findMany({ where: { complete: false }, select: { size: true, received: true } }),
  ]);
  if (count >= MAX_FILES) return fail("Es sind schon zu viele Dateien hochgeladen. Bitte sprechen Sie uns an.", 409);
  // laufende Uploads mitrechnen, damit die Festplatte nicht vollläuft
  if (!(await hasSpace(p.data.size + pending.reduce((n, f) => n + f.size - f.received, 0)))) return fail("Gerade ist nicht genug Speicherplatz frei. Bitte sprechen Sie uns an.", 507);
  const rel = `${who.bookingId}/${randomBytes(12).toString("hex")}`;
  await createFile(rel);
  const f = await prisma.customerFile.create({ data: { bookingId: who.bookingId, name: p.data.name.slice(0, 200), mime: p.data.mime || "application/octet-stream", size: p.data.size, path: rel, complete: false, uploadedBy: who.name, visibleToCustomer: who.portal } });
  return NextResponse.json({ id: f.id });
}
