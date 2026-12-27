import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { permsOf } from "@/lib/gate";
import { MAX_IMAGE, MAX_IMAGES } from "@/lib/siteImages";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

function mimeOf(d: Buffer) {
  if (d.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff) return "image/jpeg";
  if (d.toString("latin1", 0, 4) === "RIFF" && d.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
}

/** Bild für die Kundenseiten hochladen. Der Browser hat es vorher verkleinert, siehe ImagePicker. */
export async function POST(req: Request) {
  const u = await currentUser();
  if (!u || u.role === "TEAM" || !["EDIT", "REQUEST"].includes((await permsOf(u)).buchungstool)) return fail("Kein Zugriff", 403);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_IMAGE) return fail("Das Bild ist zu groß", 413);
  const data = Buffer.from(await req.arrayBuffer());
  if (data.length > MAX_IMAGE) return fail("Das Bild ist zu groß", 413);
  const mime = mimeOf(data);
  if (!mime) return fail("Bitte ein Bild wählen (JPG, PNG oder WebP)", 400);
  if ((await prisma.siteImage.count()) >= MAX_IMAGES) return fail(`Es sind schon ${MAX_IMAGES} Bilder gespeichert. Bitte erst nicht mehr genutzte löschen.`, 409);
  const q = new URL(req.url).searchParams;
  const px = (k: string) => Math.min(10000, Math.max(0, Math.floor(Number(q.get(k)) || 0)));
  const img = await prisma.siteImage.create({
    data: { name: (q.get("name") || "Bild").slice(0, 200), mime, width: px("w"), height: px("h"), size: data.length, data, createdBy: u.name },
    select: { id: true, name: true, width: true, height: true, size: true },
  });
  return NextResponse.json(img);
}
