import { prisma } from "@/lib/db";

/** Bilder der Kundenseiten, öffentlich. Ein Bild ändert sich nie, deshalb darf der Browser es dauerhaft behalten. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const img = await prisma.siteImage.findUnique({ where: { id: (await params).id }, select: { mime: true, data: true } });
  if (!img) return new Response("Nicht gefunden", { status: 404 });
  return new Response(new Uint8Array(img.data), {
    headers: { "Content-Type": img.mime, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" },
  });
}
