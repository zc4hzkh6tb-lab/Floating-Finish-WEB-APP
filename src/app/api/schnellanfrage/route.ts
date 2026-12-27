import { NextResponse, after } from "next/server";
import { mailRequestReceived } from "@/lib/autoMail";
import { siteOrigin } from "@/lib/project";
import { createQuickRequest, quickSchema } from "@/lib/quick";

export async function POST(req: Request) {
  const parsed = quickSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Ungültige Angaben" }, { status: 400 });
  if (!parsed.data.contactEmail && !parsed.data.contactPhone) return NextResponse.json({ error: "Bitte E-Mail oder Telefon angeben" }, { status: 400 });
  const b = await createQuickRequest(parsed.data, "SCHNELL", "Kunde");
  const origin = await siteOrigin();
  after(() => mailRequestReceived(b.id, origin));
  return NextResponse.json({ number: b.number }, { status: 201 });
}
