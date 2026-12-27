import { Blocks } from "@/components/site/Blocks";
import { SiteShell } from "@/components/site/SiteShell";
import { loadDesign } from "@/lib/designDb";

export const dynamic = "force-dynamic";

/** Startseite: besteht ganz aus Bausteinen, siehe Backoffice → Einstellungen → Gestaltung. */
export default async function Home() {
  const d = await loadDesign();
  return <SiteShell d={d}><Blocks blocks={d.pages.start} d={d} /></SiteShell>;
}
