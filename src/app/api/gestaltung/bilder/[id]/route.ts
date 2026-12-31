import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { mayUseImages } from "@/lib/gate";

/** Bild löschen, solange es nirgends in den Einstellungen steht (Entwurf, live, vorherige Version, Briefpapier usw.). */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u || !(await mayUseImages(u, ["EDIT"]))) return NextResponse.json({ error: "Kein Zugriff" }, { status: 403 });
  const { id } = await params;
  if (!/^[a-z0-9]{10,40}$/.test(id)) return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
  const [used, ads, waiting, confirmed] = await Promise.all([
    prisma.setting.count({ where: { value: { contains: id } } }),
    prisma.adSlot.count({ where: { image: id } }),
    prisma.changeRequest.findMany({ where: { action: { in: ["design.publishDesign", "docs.publishDocs", "ads.saveSlot"] }, status: "OFFEN" }, select: { payload: true } }),
    // Bestätigte Mappen bleiben, wie sie bestätigt wurden
    prisma.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM "Offer" WHERE "accepted"::text LIKE ${`%"${id}"%`}`,
  ]);
  if (used || ads || confirmed[0]?.n || waiting.some((w) => JSON.stringify(w.payload).includes(`"${id}"`))) return NextResponse.json({ error: "Das Bild wird noch verwendet (im Entwurf, auf der Live-Seite, in der vorherigen Version, in Dokumenten, bei einer Werbefläche, in einer bestätigten Mappe oder in einer offenen Genehmigung)." }, { status: 409 });
  await prisma.siteImage.deleteMany({ where: { id } });
  return NextResponse.json({ ok: true });
}
