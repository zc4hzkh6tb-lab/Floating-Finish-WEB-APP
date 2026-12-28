import { categoryTree } from "@/lib/articles";
import { requireArea } from "@/lib/gate";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { stockLevels } from "@/lib/stock";
import { projectHead } from "@/lib/project";
import { DocSheet } from "@/components/docs/DocSheet";
import { MaterialBody, type MaterialRow as Row } from "@/components/docs/content";
import { loadDocLook } from "@/lib/docDesignDb";
import { DocControls, projectShown } from "../../../DocControls";

export const dynamic = "force-dynamic";

export default async function MaterialPrint({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kopf?: string }> }) {
  await requireArea("jobs");
  const { id } = await params;
  const b = await prisma.bookingRequest.findUnique({
    where: { id },
    include: {
      team: { include: { site: true } },
      materials: { include: { article: true }, orderBy: { name: "asc" } },
      positions: { where: { kind: { in: ["ARTICLE", "RENT_FREE"] } }, include: { fromSite: true, staffRequest: { include: { user: { select: { name: true } } } }, article: true, parent: { include: { article: true } } }, orderBy: { sortOrder: "asc" } },
    },
  });
  if (!b) notFound();
  const [tree, levels, head, look] = await Promise.all([categoryTree(), stockLevels(), projectHead(id), loadDocLook()]);
  const site = b.team?.site ?? null;
  /** Wo das Material liegt, wenn der Standort des Teams nicht reicht. */
  const elsewhere = (articleId: string | null, need: number) => {
    if (!articleId || !site || !levels.isSpread(articleId) || levels.articles.get(articleId)?.placeholder) return null;
    const here = levels.siteHave(articleId, site.id);
    if (here >= need) return null;
    const rest = levels.sites.filter((s) => s.id !== site.id && levels.siteHave(articleId, s.id) > 0).map((s) => `${s.name} ${levels.siteHave(articleId, s.id)}`);
    return `Liegt nicht komplett am Lagerort. ${site.name}: ${here}${rest.length ? `, weitere: ${rest.join(", ")}` : ""}`;
  };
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
  const shown = projectShown(look, "materialliste", (await searchParams).kopf);
  const date = new Date().toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" });
  return (
    <DocSheet
      doc="materialliste"
      look={look}
      title={`Packliste #${b.number}`}
      meta={[`Stand ${date}`, b.team ? `${b.team.name}${site ? ` · Material von ${site.name}` : ""}` : ""]}
      vars={{ nummer: `#${b.number}`, datum: date }}
      recipient={head!.recipient}
      project={head!.project}
      showProject={shown}
      controls={<DocControls back={`/backoffice/anfragen/${b.id}?tab=positionen`} backLabel={`Zurück zu Job #${b.number}`} filename={`Packliste #${b.number}.pdf`} href={`/backoffice/anfragen/${b.id}/material`} shown={shown} />}
    >
      <MaterialBody groups={sorted} />
    </DocSheet>
  );
}
