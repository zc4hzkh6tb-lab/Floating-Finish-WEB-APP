import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { CHUNK } from "@/lib/uploadLimits";
import { notifyOffice, removeCustomerFile, uploader, writeChunk } from "@/lib/uploads";

type Ctx = { params: Promise<{ id: string }> };
const fail = (error: string, status: number, received?: number) => NextResponse.json({ error, received }, { status });

async function load(req: Request, { params }: Ctx) {
  const file = await prisma.customerFile.findUnique({ where: { id: (await params).id }, select: { id: true, bookingId: true, name: true, size: true, received: true, complete: true, path: true } });
  const who = file && (await uploader(file.bookingId, req.headers.get("x-portal-token")));
  return file && who && file.path ? { ...file, path: file.path, who } : null;
}

/** Ein Stück ab ?offset=… anhängen. Passt der Stand nicht, antwortet 409 mit dem bisher empfangenen Stand. */
export async function PUT(req: Request, ctx: Ctx) {
  const f = await load(req, ctx);
  if (!f) return fail("Kein Zugriff", 403);
  if (f.complete) return NextResponse.json({ received: f.size, complete: true });
  const offset = Number(new URL(req.url).searchParams.get("offset"));
  if (offset !== f.received) return fail("Falscher Stand", 409, f.received);
  const length = Number(req.headers.get("content-length"));
  if (!(length > 0 && length <= CHUNK && offset + length <= f.size)) return fail("Ungültiges Stück", 400);
  const data = new Uint8Array(await req.arrayBuffer());
  if (data.length !== length) return fail("Stück unvollständig", 400);
  await writeChunk(f.path, offset, data);
  const received = offset + length;
  const complete = received === f.size;
  const { count } = await prisma.customerFile.updateMany({ where: { id: f.id, received: offset, complete: false }, data: { received, complete } });
  if (count && complete && f.who.portal) await notifyOffice(f.bookingId, f.name);
  return NextResponse.json({ received, complete });
}

/** Laufenden Upload abbrechen. Fertige Dateien löscht nur das Backoffice. */
export async function DELETE(req: Request, ctx: Ctx) {
  const f = await load(req, ctx);
  if (!f || f.complete) return fail("Kein Zugriff", 403);
  await removeCustomerFile(f.id);
  return NextResponse.json({ ok: true });
}
