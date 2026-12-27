import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import { uploadPath } from "@/lib/uploads";

// Nur diese Arten zeigt der Browser direkt an. Alles andere (z. B. HTML, SVG) wird heruntergeladen,
// damit hochgeladene Dateien keinen Code auf unserer Seite ausführen können.
const INLINE = /^(image\/(png|jpe?g|gif|webp|avif|bmp)|video\/[\w.+-]+|audio\/[\w.+-]+|application\/pdf)$/i;

/** Kundendatei ausliefern: für angemeldete Backoffice-Nutzer oder mit gültigem Portal-Link (?t=…). ?dl=1 = herunterladen. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const q = new URL(req.url).searchParams;
  const t = q.get("t");
  const file = await prisma.customerFile.findUnique({ where: { id }, select: { name: true, mime: true, path: true, complete: true, visibleToCustomer: true, booking: { select: { portalToken: true } } } });
  if (!file || !file.complete) return new Response("Nicht gefunden", { status: 404 });
  const s = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  const ok = (s && (s.role === "ADMIN" || s.role === "PLANUNG")) || (t && file.visibleToCustomer && file.booking.portalToken && t === file.booking.portalToken);
  if (!ok) return new Response("Kein Zugriff", { status: 403 });
  const inline = INLINE.test(file.mime) && !q.has("dl");
  const headers: Record<string, string> = {
    "Content-Type": INLINE.test(file.mime) ? file.mime : "application/octet-stream",
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16))}`,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, max-age=300",
  };
  if (!file.path) {
    // ältere Dateien liegen noch in der Datenbank
    const old = await prisma.customerFile.findUnique({ where: { id }, select: { data: true } });
    return old?.data ? new Response(new Uint8Array(old.data), { headers }) : new Response("Nicht gefunden", { status: 404 });
  }
  const full = uploadPath(file.path);
  const size = (await stat(full).catch(() => null))?.size;
  if (size == null) return new Response("Datei fehlt auf dem Server", { status: 404 });
  // Teilstücke, damit Videos sofort starten und man darin springen kann
  let start = 0;
  let end = size - 1;
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  const partial = !!range && !!(range[1] || range[2]);
  if (partial) {
    if (range[1]) {
      start = Number(range[1]);
      if (range[2]) end = Math.min(end, Number(range[2]));
    } else start = Math.max(0, size - Number(range[2]));
    if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
  }
  headers["Accept-Ranges"] = "bytes";
  headers["Content-Length"] = String(end - start + 1);
  return new Response(Readable.toWeb(createReadStream(full, { start, end })) as ReadableStream, { status: partial ? 206 : 200, headers });
}
