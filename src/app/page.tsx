import { Blocks } from "@/components/site/Blocks";
import { SiteShell } from "@/components/site/SiteShell";
import { prisma } from "@/lib/db";
import { loadDesign } from "@/lib/designDb";
import { packageText } from "@/lib/homepageTemplate";

export const dynamic = "force-dynamic";

/** Startseite: besteht ganz aus Bausteinen, siehe Backoffice → Einstellungen → Gestaltung. */
export default async function Home() {
  const [d, packages] = await Promise.all([
    loadDesign(),
    prisma.package.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" }, select: { code: true, name: true, description: true, priceCategory: true } }),
  ]);
  return <SiteShell d={d}><Blocks blocks={d.pages.start} d={d} packages={packages.map((p) => ({ ...p, description: packageText(p.code, p.description) }))} /></SiteShell>;
}
