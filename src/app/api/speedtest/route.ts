import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

export const dynamic = "force-dynamic";
const MAX = 25 * 1024 * 1024;

async function authed() {
  return !!(await verifySession((await cookies()).get(SESSION_COOKIE)?.value));
}

/** Download-Test: liefert zufällige Bytes. */
export async function GET(req: Request) {
  if (!(await authed())) return new Response("Nicht angemeldet", { status: 401 });
  const n = Math.min(MAX, Math.max(1024, parseInt(new URL(req.url).searchParams.get("bytes") ?? "", 10) || 5_000_000));
  const chunk = new Uint8Array(65536).map(() => (Math.random() * 256) | 0);
  let sent = 0;
  const stream = new ReadableStream({
    pull(c) {
      if (sent >= n) return c.close();
      const k = Math.min(chunk.length, n - sent);
      c.enqueue(chunk.subarray(0, k));
      sent += k;
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store", "Content-Length": String(n) } });
}

/** Upload-Test: liest den Body und meldet die Größe. */
export async function POST(req: Request) {
  if (!(await authed())) return new Response("Nicht angemeldet", { status: 401 });
  const buf = await req.arrayBuffer();
  return Response.json({ bytes: buf.byteLength });
}
