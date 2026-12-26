import { categoryTree } from "@/lib/articles";
import { requireArea } from "@/lib/gate";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { fmtDay } from "@/lib/labels";
import { PrintButton } from "../../../PrintButton";

export const dynamic = "force-dynamic";

export default async function MaterialPrint({ params }: { params: Promise<{ id: string }> }) {
  await requireArea("jobs");
  const { id } = await params;
  const b = await prisma.bookingRequest.findUnique({
    where: { id },
    include: {
      days: { orderBy: { date: "asc" } },
      materials: { include: { article: true }, orderBy: { name: "asc" } },
      positions: { where: { kind: { in: ["ARTICLE", "RENT_FREE"] } }, include: { article: true, parent: { include: { article: true } } }, orderBy: { sortOrder: "asc" } },
    },
  });
  if (!b) notFound();
  const tree = await categoryTree();
  type Row = { id: string; quantity: number; name: string; number?: string | null; note?: string | null; storage?: string | null; rentIn?: boolean };
  const groups = new Map<string, Row[]>();
  const push = (cat: string | null | undefined, r: Row) => {
    const k = (cat && tree.byId.get(cat)?.path) || "Sonstiges";
    groups.set(k, [...(groups.get(k) ?? []), r]);
  };
  // Positionen haben Vorrang; ältere Jobs ohne Positionen nutzen die alte Materialliste
  if (b.positions.length) for (const p of b.positions) push(p.bundleChild && p.parent?.article ? p.parent.article.categoryId : p.article?.categoryId, { id: p.id, quantity: p.quantity, name: p.bundleChild ? `└ ${p.name}` : p.article?.isBundle ? `${p.name} (${p.article.bundleFixed ? "feste Einheit" : "Set"})` : p.name, number: p.number, storage: p.article?.storage, rentIn: p.rentIn });
  else for (const m of b.materials) push(m.article?.categoryId, { id: m.id, quantity: m.quantity, name: m.name, note: m.note, storage: m.article?.storage });
  const sorted = [...groups].sort(([a], [b2]) => a.localeCompare(b2, "de"));
  return (
    <div className="mx-auto max-w-3xl bg-white px-8 py-8 text-black print:p-0">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">Packliste #{b.number}</h1>
          <p>{b.eventName} · {b.eventLocation}</p>
          <p className="text-sm">{b.days.map((d) => fmtDay(d.date)).join(", ")}</p>
        </div>
        <PrintButton back={`/backoffice/anfragen/${b.id}?tab=positionen`} backLabel={`Zurück zu Job #${b.number}`} />
      </div>
      {sorted.map(([cat, items]) => (
        <div key={cat} className="mt-6">
          <h2 className="border-b border-black font-semibold">{cat}</h2>
          <table className="w-full text-sm">
            <tbody>
              {items.map((m) => (
                <tr key={m.id} className="border-b border-neutral-300">
                  <td className="w-8 py-1">☐</td>
                  <td className="w-14 py-1 text-right pr-3">{m.quantity.toLocaleString("de-DE")}×</td>
                  <td className="w-14 py-1 font-mono text-xs text-neutral-500">{m.number ?? ""}</td>
                  <td className="py-1">{m.name}{m.note ? <span className="text-neutral-600"> – {m.note}</span> : null}{m.rentIn ? <span className="ml-2 rounded border border-black px-1 text-[10px]">ZUMIETE</span> : null}</td>
                  <td className="py-1 text-right text-xs text-neutral-500">{m.storage ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
