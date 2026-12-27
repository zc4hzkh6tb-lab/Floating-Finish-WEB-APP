import { categoryTree } from "@/lib/articles";
import { requireArea } from "@/lib/gate";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { stockLevels } from "@/lib/stock";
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
      team: { include: { site: true } },
      materials: { include: { article: true }, orderBy: { name: "asc" } },
      positions: { where: { kind: { in: ["ARTICLE", "RENT_FREE"] } }, include: { fromSite: true, staffRequest: { include: { user: { select: { name: true } } } }, article: true, parent: { include: { article: true } } }, orderBy: { sortOrder: "asc" } },
    },
  });
  if (!b) notFound();
  const [tree, levels] = await Promise.all([categoryTree(), stockLevels()]);
  const site = b.team?.site ?? null;
  /** Wo das Material liegt, wenn der Standort des Teams nicht reicht. */
  const elsewhere = (articleId: string | null, need: number) => {
    if (!articleId || !site || !levels.isSpread(articleId) || levels.articles.get(articleId)?.placeholder) return null;
    const here = levels.siteHave(articleId, site.id);
    if (here >= need) return null;
    const rest = levels.sites.filter((s) => s.id !== site.id && levels.siteHave(articleId, s.id) > 0).map((s) => `${s.name} ${levels.siteHave(articleId, s.id)}`);
    return `Liegt nicht komplett am Lagerort. ${site.name}: ${here}${rest.length ? `, weitere: ${rest.join(", ")}` : ""}`;
  };
  type Row = { id: string; quantity: number; name: string; number?: string | null; note?: string | null; storage?: string | null; rentIn?: boolean; open?: boolean; place?: string | null };
  const groups = new Map<string, Row[]>();
  const push = (cat: string | null | undefined, r: Row) => {
    const k = (cat && tree.byId.get(cat)?.path) || "Sonstiges";
    groups.set(k, [...(groups.get(k) ?? []), r]);
  };
  const brought = new Map<string, Row[]>();
  const seats = (p: { id: string; quantity: number }) => p.quantity - new Set(b.positions.filter((c) => c.parentId === p.id && c.staffRequestId).map((c) => c.staffRequestId)).size;
  // Positionen haben Vorrang; ältere Jobs ohne Positionen nutzen die alte Materialliste
  if (b.positions.length) for (const p of b.positions) {
    if (p.staffRequest) {
      const k = `Bringt ${p.staffRequest.user.name} mit (${p.staffRequest.task})`;
      brought.set(k, [...(brought.get(k) ?? []), { id: p.id, quantity: p.quantity, name: p.bundleChild ? `└ ${p.name}` : p.name, number: p.number }]);
      continue;
    }
    if (p.article?.crewPositionId) {
      if (seats(p) > 0) push(p.article.categoryId, { id: p.id, quantity: seats(p), name: p.name, number: p.number, place: "Person noch nicht zugesagt." });
      continue;
    }
    push(p.bundleChild && p.parent?.article ? p.parent.article.categoryId : p.article?.categoryId, { id: p.id, quantity: p.quantity, name: p.bundleChild ? `└ ${p.name}` : p.article?.isBundle ? `${p.name} (${p.article.bundleFixed ? "feste Einheit" : "Set"})` : p.name, number: p.number, storage: p.article?.storage, rentIn: p.rentIn, open: !!p.article?.placeholder, place: p.rentIn ? null : p.fromSite && p.fromSiteId !== site?.id ? `Bei ${p.fromSite.name} holen.` : elsewhere(p.articleId, p.quantity) });
  }
  else for (const m of b.materials) push(m.article?.categoryId, { id: m.id, quantity: m.quantity, name: m.name, note: m.note, storage: m.article?.storage });
  const sorted = [...[...groups].sort(([a], [b2]) => a.localeCompare(b2, "de")), ...brought];
  return (
    <div className="mx-auto max-w-3xl bg-white px-8 py-8 text-black print:p-0">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">Packliste #{b.number}</h1>
          <p>{b.eventName} · {b.eventLocation}</p>
          <p className="text-sm">{b.days.map((d) => fmtDay(d.date)).join(", ")}</p>
          {b.team && <p className="text-sm">{b.team.name}{site ? ` · Material von ${site.name}` : ""}</p>}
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
                  <td className="py-1">{m.name}{m.note ? <span className="text-neutral-600"> – {m.note}</span> : null}{m.rentIn ? <span className="ml-2 rounded border border-black px-1 text-[10px]">ZUMIETE</span> : null}{m.open ? <span className="ml-2 rounded border border-black px-1 text-[10px]">GERÄT NOCH OFFEN</span> : null}{m.place ? <div className="text-xs font-semibold">{m.place}</div> : null}</td>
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
