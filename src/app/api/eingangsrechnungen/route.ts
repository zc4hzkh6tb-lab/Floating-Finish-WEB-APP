import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { permsOf } from "@/lib/gate";
import { MAX_PURCHASE_FILE } from "@/lib/purchases";
import { importFile, purchaseMime } from "@/lib/purchasesDb";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Eingangsrechnung hochladen und auslesen. Sie steht danach auf „zu prüfen“ und zählt noch nirgends mit. */
export async function POST(req: Request) {
  const u = await currentUser();
  if (!u || u.role === "TEAM" || !["EDIT", "REQUEST"].includes((await permsOf(u)).einkauf)) return fail("Kein Zugriff", 403);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_PURCHASE_FILE) return fail("Die Datei ist größer als 15 MB", 413);
  const data = Buffer.from(await req.arrayBuffer());
  if (data.length > MAX_PURCHASE_FILE) return fail("Die Datei ist größer als 15 MB", 413);
  const mime = purchaseMime(data);
  if (!mime) return fail("Bitte ein PDF, eine XML-Rechnung oder ein Foto wählen", 400);
  return NextResponse.json(await importFile(data, mime, new URL(req.url).searchParams.get("name") || "Rechnung", u.name));
}
