import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";

/** Beleg anzeigen. XML wird nur heruntergeladen, nie im Browser ausgeführt. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireArea("einkauf");
  const f = await prisma.purchaseFile.findUnique({ where: { invoiceId: (await params).id } });
  if (!f) return new Response("Nicht gefunden", { status: 404 });
  const xml = f.mime === "text/xml";
  return new Response(new Uint8Array(f.data), {
    headers: { "Content-Type": xml ? "application/octet-stream" : f.mime, "Content-Disposition": `${xml ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(f.name)}`, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" },
  });
}
