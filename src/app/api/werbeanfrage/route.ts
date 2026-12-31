import { NextResponse, after } from "next/server";
import { adSchema } from "@/lib/ads";
import { createInquiry, loadAdSettings, notifyInquiry } from "@/lib/adsDb";
import { mayPreviewAds } from "@/lib/adsAccess";
import { siteOrigin } from "@/lib/project";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Werbeanfrage von der öffentlichen Seite /werbung. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = adSchema.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Ungültige Angaben", 400);
  if (!(await loadAdSettings()).werbung_online && !(await mayPreviewAds())) return fail("Werbeanfragen sind gerade nicht möglich.", 403);
  // Unsichtbares Feld: Menschen lassen es leer, Programme füllen es aus. Sie bekommen keine Fehlermeldung.
  if (body.fax) return NextResponse.json({ number: 0 }, { status: 201 });
  const r = await createInquiry(parsed.data);
  if ("error" in r) return fail(r.error, r.status);
  const origin = await siteOrigin();
  after(() => notifyInquiry(r.id, origin));
  return NextResponse.json({ number: r.number }, { status: 201 });
}
