import Link from "next/link";
import { SiteShell } from "@/components/site/SiteShell";
import { mayPreviewAds } from "@/lib/adsAccess";
import { loadAdSettings } from "@/lib/adsDb";
import { loadDesign } from "@/lib/designDb";

export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const [d, s, staff] = await Promise.all([loadDesign(), loadAdSettings(), mayPreviewAds()]);
  return (
    <SiteShell d={d}>
      {!s.werbung_online && staff && (
        <p className="border-b border-amber-700 bg-amber-950 px-4 py-2 text-center text-sm text-amber-100">Vorschau: Diese Seite sehen nur angemeldete Leute aus dem Büro. Freischalten im <Link href="/werbetool/einstellungen" className="underline">Werbungstool</Link>.</p>
      )}
      {s.werbung_online || staff ? children : (
        <div className="mx-auto max-w-xl px-4 py-24 text-center">
          <h1 className="text-2xl font-bold">Hier entsteht unsere Werbeseite</h1>
          <p className="mt-3 text-neutral-400">Bald kannst du hier Werbeflächen auswählen und anfragen.</p>
        </div>
      )}
    </SiteShell>
  );
}
