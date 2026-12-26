import Link from "next/link";
import { loadBookingTexts } from "@/lib/bookingTextsDb";

export const dynamic = "force-dynamic";

export default async function Home() {
  const t = await loadBookingTexts();
  return (
    <div className="mx-auto flex min-h-[80vh] max-w-3xl flex-col items-center justify-center px-4 text-center">
      <p className="text-sm uppercase tracking-widest text-amber-400">{t.start_oberzeile}</p>
      <h1 className="mt-4 text-4xl font-bold sm:text-5xl">{t.start_titel}</h1>
      <p className="mt-6 text-lg text-neutral-400">{t.start_text}</p>
      <div className="mt-10 flex flex-wrap justify-center gap-3"><Link href="/buchen" className="btn-primary">Jetzt Stream anfragen</Link><Link href="/buchen/schnell" className="btn-ghost !px-5 !py-2.5">Schnellanfrage</Link></div>
    </div>
  );
}
