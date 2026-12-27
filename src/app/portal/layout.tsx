import { SiteShell } from "@/components/site/SiteShell";
import { loadDesign } from "@/lib/designDb";

export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const d = await loadDesign();
  return <SiteShell d={d} background={d.portalBackground}>{children}</SiteShell>;
}
