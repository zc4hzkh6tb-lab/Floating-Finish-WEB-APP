import QRCode from "qrcode";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { PHYSICAL } from "@/lib/stock";
import { articleQr, unitLabel, unitQr } from "@/lib/scan";
import { PrintButton } from "../../PrintButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "QR-Etiketten" };

/** Etikettenbogen: je Gerät ein QR-Code, dazu ein Artikel-Code für Mengenartikel (Kabel, Adapter …). */
export default async function LabelsPage({ searchParams }: { searchParams: Promise<{ artikel?: string; kategorie?: string }> }) {
  await requireArea("material");
  const sp = await searchParams;
  const articles = await prisma.article.findMany({
    where: { active: true, ...PHYSICAL, ...(sp.artikel ? { id: sp.artikel } : {}), ...(sp.kategorie ? { categoryId: sp.kategorie } : {}) },
    orderBy: [{ number: "asc" }, { name: "asc" }],
    include: { units: { where: { status: { not: "AUSGEMUSTERT" } }, orderBy: { inventoryNo: "asc" } } },
    take: sp.artikel ? 1 : 300,
  });
  const labels: { key: string; qr: string; title: string; sub: string }[] = [];
  for (const a of articles) {
    if (a.units.length) {
      for (const u of a.units) labels.push({ key: u.id, qr: unitQr(u), title: a.name, sub: `${unitLabel(u)}${u.serial && u.serial !== unitLabel(u) ? ` · SN ${u.serial}` : ""}` });
    } else labels.push({ key: a.id, qr: articleQr(a), title: a.name, sub: `Art.-Nr. ${a.number ?? "–"} · Mengenartikel` });
  }
  const svgs = await Promise.all(labels.map((l) => QRCode.toString(l.qr, { type: "svg", margin: 0, errorCorrectionLevel: "M" })));
  return (
    <div className="mx-auto min-h-screen max-w-4xl bg-white p-6 text-black print:p-0">
      <div className="mb-4 flex items-center justify-between print:hidden">
        <div>
          <h1 className="text-xl font-bold">QR-Etiketten ({labels.length})</h1>
          <p className="text-sm text-neutral-600">Format ca. 60 × 30 mm. Auf Etikettenbogen oder Normalpapier drucken und ausschneiden.</p>
        </div>
        <PrintButton back={sp.artikel ? `/backoffice/inventar/${sp.artikel}` : "/backoffice/inventar"} backLabel="Inventar" />
      </div>
      <div className="grid grid-cols-3 gap-2 print:gap-1">
        {labels.map((l, i) => (
          <div key={l.key} className="flex h-[30mm] items-center gap-2 overflow-hidden rounded border border-neutral-400 p-1.5 break-inside-avoid">
            <div className="size-[26mm] shrink-0 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svgs[i] }} />
            <div className="min-w-0 text-[10px] leading-tight">
              <div className="font-bold">{l.title}</div>
              <div>{l.sub}</div>
              <div className="mt-1 font-mono text-[8px] text-neutral-500">{l.qr.length > 24 ? `${l.qr.slice(0, 24)}…` : l.qr}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
