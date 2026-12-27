import { SiteShell } from "@/components/site/SiteShell";
import { loadDesign } from "@/lib/designDb";

export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const d = await loadDesign();
  return <SiteShell d={d} background={d.portalBackground}><div className="ff-paper py-6 print:p-0">{children}</div></SiteShell>;
}
