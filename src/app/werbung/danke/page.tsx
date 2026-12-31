import Link from "next/link";
import { loadAdSettings } from "@/lib/adsDb";

export const metadata = { title: "Anfrage gesendet" };

export default async function DankePage({ searchParams }: { searchParams: Promise<{ nr?: string }> }) {
  const [{ nr }, s] = await Promise.all([searchParams, loadAdSettings()]);
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-3xl font-bold">Danke für dein Interesse!</h1>
      {nr && /^\d+$/.test(nr) && <p className="mt-4 text-neutral-400">Anfrage-Nr. W-{nr}</p>}
      <p className="mt-4 whitespace-pre-line text-neutral-300">{s.werbung_danke}</p>
      <Link href="/" className="btn-ghost mt-8 inline-block">Zur Startseite</Link>
    </div>
  );
}
