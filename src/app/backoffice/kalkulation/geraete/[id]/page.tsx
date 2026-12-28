import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { lineSums } from "@/lib/costing";
import { actualUse, loadCatalog } from "@/lib/costingDb";
import { requireArea } from "@/lib/gate";
import { Back, Page } from "../../../ui";
import { DeviceCalculator } from "../../DeviceCalculator";

export const dynamic = "force-dynamic";
export const metadata = { title: "Gerät kalkulieren" };

export default async function DevicePage({ params }: { params: Promise<{ id: string }> }) {
  const { level, perms } = await requireArea("angebote");
  const { id } = await params;
  const catalog = await loadCatalog();
  const a = catalog.articles.find((x) => x.id === id);
  if (!a) notFound();
  if (a.isSet) redirect(`/backoffice/kalkulation/sets/a-${id}`);
  const actual = await actualUse(a.id, a.quantity);
  return (
    <Page title={a.name} back={<Back href="/backoffice/kalkulation" label="Einzelgeräte" />} actions={perms.material !== "NONE" && <Link href={`/backoffice/inventar/${a.id}`} className="btn-ghost">Zum Artikel</Link>}>
      <DeviceCalculator
        article={{ id: a.id, kind: a.kind, purchasePrice: a.purchasePrice, rentalPrice: a.rentalPrice }}
        saved={a.costing}
        lines={lineSums(catalog.linesOf.get(a.id) ?? [], catalog.piecesOf)}
        costsHref={perms.material !== "NONE" ? `/backoffice/inventar/${a.id}#kosten` : null}
        rules={catalog.rules}
        actual={actual}
        canSave={level === "EDIT" || level === "REQUEST"}
        canApply={perms.material === "EDIT" || perms.material === "REQUEST"}
      />
    </Page>
  );
}
