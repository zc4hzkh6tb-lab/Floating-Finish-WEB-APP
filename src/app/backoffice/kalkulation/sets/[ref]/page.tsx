import Link from "next/link";
import { notFound } from "next/navigation";
import { loadCatalog } from "@/lib/costingDb";
import { requireArea } from "@/lib/gate";
import { Back, Page } from "../../../ui";
import { SetCalculator } from "../../SetCalculator";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set kalkulieren" };

export default async function SetPage({ params }: { params: Promise<{ ref: string }> }) {
  const { level, perms } = await requireArea("angebote");
  const { ref } = await params;
  const [type, id] = ref.split("-");
  const catalog = await loadCatalog();
  const rig = type === "r" ? catalog.rigs.find((r) => r.id === id) : undefined;
  const article = type === "a" ? catalog.articles.find((a) => a.id === id && a.isSet) : undefined;
  const set = rig ?? article;
  if (!set) notFound();
  const canSave = level === "EDIT" || level === "REQUEST";
  return (
    <Page title={set.name} intro={<Back href="/backoffice/kalkulation/sets" label="Sets & Anlagen" />} actions={perms.material !== "NONE" && <Link href={rig ? `/backoffice/anlagen/${id}` : `/backoffice/inventar/${id}#bundle`} className="btn-ghost">Teile bearbeiten</Link>}>
      <SetCalculator
        setRef={ref}
        parts={rig ? rig.parts : catalog.partsOf(article!.bundleItems)}
        saved={{ discountPct: set.costing?.discountPct ?? null, extraPurchase: set.costing?.extraPurchase ?? null }}
        current={rig ? (rig.costing?.price ?? null) : article!.rentalPrice}
        rules={catalog.rules}
        canSave={canSave}
        canApply={canSave && (!!rig || perms.material === "EDIT" || perms.material === "REQUEST")}
      />
    </Page>
  );
}
