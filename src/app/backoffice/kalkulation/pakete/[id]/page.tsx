import { notFound } from "next/navigation";
import { emptyPackage, packageSchema } from "@/lib/costing";
import { crewRates, loadCatalog, materialChoices } from "@/lib/costingDb";
import { prisma } from "@/lib/db";
import { requireArea } from "@/lib/gate";
import { Back, DeleteButton, Page } from "../../../ui";
import { deleteCalculation, duplicateCalculation } from "../../actions";
import { PackageCalculator } from "../../PackageCalculator";

export const dynamic = "force-dynamic";
export const metadata = { title: "Paket kalkulieren" };

export default async function CalculationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string }> }) {
  const { level, perms } = await requireArea("angebote");
  const [{ id }, { ok }] = await Promise.all([params, searchParams]);
  const [c, catalog] = await Promise.all([prisma.calculation.findUnique({ where: { id } }), loadCatalog()]);
  if (!c) notFound();
  const [rates, packages, jobs] = await Promise.all([
    crewRates(catalog.rules),
    prisma.package.findMany({ where: { OR: [{ active: true }, { id: c.packageId ?? "" }] }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, price: true } }),
    prisma.bookingRequest.findMany({ where: { OR: [{ status: { notIn: ["ABGERECHNET", "ABGESAGT"] } }, { id: c.bookingId ?? "" }] }, orderBy: { number: "desc" }, select: { id: true, number: true, eventName: true } }),
  ]);
  const data = packageSchema.safeParse(c.data);
  const may = (l: string) => l === "EDIT" || l === "REQUEST";
  return (
    <Page title={c.name} intro={<Back href="/backoffice/kalkulation/pakete" label="Pakete" />} actions={may(level) && <><form action={duplicateCalculation}><input type="hidden" name="id" value={c.id} /><button className="btn-ghost">Kopieren</button></form><DeleteButton action={deleteCalculation} id={c.id} /></>}>
      {ok === "paket" && <p role="status" className="rounded-lg border border-emerald-800 px-3 py-2 text-sm text-emerald-300">Gespeichert. Der Preis pro Tag steht jetzt im Paket.</p>}
      {ok === "job" && c.bookingId && <p role="status" className="rounded-lg border border-emerald-800 px-3 py-2 text-sm text-emerald-300">Gespeichert. Der Preis steht als pauschale Position im <a href={`/backoffice/anfragen/${c.bookingId}?tab=positionen`} className="underline">Job</a>.</p>}
      <PackageCalculator
        id={c.id}
        name={c.name}
        packageId={c.packageId ?? ""}
        bookingId={c.bookingId ?? ""}
        initial={data.success ? data.data : emptyPackage(catalog.rules)}
        scale={catalog.rules.scale}
        materials={materialChoices(catalog)}
        crew={rates.map(({ id, name, cost, price }) => ({ ref: id, name, cost, price }))}
        packages={packages}
        jobs={jobs}
        canSave={may(level)}
        canPackage={may(perms.buchungstool)}
        canJob={may(perms.jobs)}
      />
    </Page>
  );
}
