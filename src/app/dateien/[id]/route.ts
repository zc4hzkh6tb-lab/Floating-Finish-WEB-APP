import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

/** Kundendatei ausliefern: für angemeldete Backoffice-Nutzer oder mit gültigem Portal-Link (?t=…). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = new URL(req.url).searchParams.get("t");
  const file = await prisma.customerFile.findUnique({ where: { id }, include: { booking: { select: { portalToken: true } } } });
  if (!file) return new Response("Nicht gefunden", { status: 404 });
  const s = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  const ok = (s && (s.role === "ADMIN" || s.role === "PLANUNG")) || (t && file.booking.portalToken && t === file.booking.portalToken);
  if (!ok) return new Response("Kein Zugriff", { status: 403 });
  return new Response(new Uint8Array(file.data), { headers: { "Content-Type": file.mime, "Content-Disposition": `inline; filename="${encodeURIComponent(file.name)}"`, "Cache-Control": "private, max-age=300" } });
}
