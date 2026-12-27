import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { permsOf } from "@/lib/gate";
import { DESIGN_KEYS } from "@/lib/designDb";

/** Bild löschen, solange es weder im Entwurf noch in der aktuellen oder letzten Veröffentlichung steckt. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u || u.role === "TEAM" || (await permsOf(u)).buchungstool !== "EDIT") return NextResponse.json({ error: "Kein Zugriff" }, { status: 403 });
  const { id } = await params;
  const [used, waiting] = await Promise.all([
    prisma.setting.count({ where: { key: { in: Object.values(DESIGN_KEYS) }, value: { contains: `"${id}"` } } }),
    prisma.changeRequest.findMany({ where: { action: "design.publishDesign", status: "OFFEN" }, select: { payload: true } }),
  ]);
  if (used || waiting.some((w) => JSON.stringify(w.payload).includes(`"${id}"`))) return NextResponse.json({ error: "Das Bild wird noch verwendet (im Entwurf, auf der Live-Seite, in der vorherigen Version oder in einer offenen Genehmigung)." }, { status: 409 });
  await prisma.siteImage.deleteMany({ where: { id } });
  return NextResponse.json({ ok: true });
}
