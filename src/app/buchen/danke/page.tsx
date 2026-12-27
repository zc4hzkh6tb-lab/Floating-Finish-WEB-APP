import Link from "next/link";
import { Blocks } from "@/components/site/Blocks";
import { loadBookingTexts } from "@/lib/bookingTextsDb";
import { loadDesign } from "@/lib/designDb";

export default async function DankePage({ searchParams }: { searchParams: Promise<{ nr?: string }> }) {
  const [{ nr }, t, d] = await Promise.all([searchParams, loadBookingTexts(), loadDesign()]);
  return (
    <>
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-3xl font-bold">{t.danke_titel}</h1>
      {nr && <p className="mt-4 text-neutral-400">Anfrage-Nr. {nr}</p>}
      <p className="mt-4 text-neutral-300">{t.danke_text}</p>
      <Link href="/" className="btn-ghost mt-8 inline-block">Zur Startseite</Link>
    </div>
    <Blocks blocks={d.pages.danke} d={d} />
    </>
  );
}
