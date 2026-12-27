import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { permsOf } from "@/lib/gate";

/** Bild löschen, solange es nirgends in den Einstellungen steht (Entwurf, live, vorherige Version, Briefpapier usw.). */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u || u.role === "TEAM" || (await permsOf(u)).buchungstool !== "EDIT") return NextResponse.json({ error: "Kein Zugriff" }, { status: 403 });
  const { id } = await params;
  if (!/^[a-z0-9]{10,40}$/.test(id)) return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
  const [used, waiting] = await Promise.all([
    prisma.setting.count({ where: { value: { contains: id } } }),
    prisma.changeRequest.findMany({ where: { action: "design.publishDesign", status: "OFFEN" }, select: { payload: true } }),
  ]);
  if (used || waiting.some((w) => JSON.stringify(w.payload).includes(`"${id}"`))) return NextResponse.json({ error: "Das Bild wird noch verwendet (im Entwurf, auf der Live-Seite, in der vorherigen Version, in Dokumenten oder in einer offenen Genehmigung)." }, { status: 409 });
  await prisma.siteImage.deleteMany({ where: { id } });
  return NextResponse.json({ ok: true });
}
