import { planArea, requireArea } from "@/lib/gate";
import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { categoryTree } from "@/lib/articles";
import { cableList, sectionPacking, type PlanData } from "@/lib/plan";
import { projectHead } from "@/lib/project";
import { DocSheet } from "@/components/docs/DocSheet";
import { CableBody, SectionBody } from "@/components/docs/content";
import { loadDocLook } from "@/lib/docDesignDb";
import { DocControls, projectShown } from "../../../DocControls";

export const dynamic = "force-dynamic";
export const metadata = { title: "Planliste" };

export default async function PlanList({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ art?: string; kopf?: string }> }) {
  const { id } = await params;
  const { art = "kabel", kopf } = await searchParams;
  await requireArea(await planArea(id));
  const [plan, look, tree, arts] = await Promise.all([
    prisma.plan.findUnique({ where: { id }, select: { id: true, name: true, data: true, bookingId: true } }),
    loadDocLook(),
    categoryTree(),
    prisma.article.findMany({ where: { active: true }, select: { id: true, number: true, name: true, categoryId: true, storage: true, weightKg: true } }),
  ]);
  if (!plan) notFound();
  const articles = arts.map((a) => ({ id: a.id, number: a.number, name: a.name, path: (a.categoryId && tree.byId.get(a.categoryId)?.path) || "" }));
  const byId = new Map(arts.map((a) => [a.id, a]));
  const d = { items: [], lines: [], ...(plan.data as object) } as PlanData;
  const cables = cableList(d, articles);
  const packing = sectionPacking(d, articles);
  const sections = [...(d.sections ?? []), { id: "", name: "Ohne Abschnitt", color: "#9ca3af" }].filter((x) => packing.has(x.id));
  const tab = (a: string, l: string) => <Link href={`?art=${a}`} className={`rounded px-2 py-1 text-xs ${art === a ? "bg-black text-white" : "border border-neutral-400"}`}>{l}</Link>;
  const head = plan.bookingId ? await projectHead(plan.bookingId) : null;
  const date = new Date().toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" });
  const title = art === "kabel" ? "Kabelliste" : "Packliste je Abschnitt";
  return (
    <DocSheet
      doc="planliste"
      look={look}
      title={`${title} · ${plan.name}`}
      meta={[head ? `Projekt #${head.b.number}` : "", `Stand ${date}`]}
      vars={{ nummer: head ? `#${head.b.number}` : "", datum: date, ...(head ? {} : { projekt: "", veranstaltung: plan.name, veranstalter: "", ansprechpartner: "", ort: "", termin: "" }) }}
      recipient={head?.recipient}
      project={head?.project}
      showProject={projectShown(look, "planliste", kopf)}
      controls={<><DocControls back={`/backoffice/plaene/${plan.id}`} backLabel="Zum Plan" filename={`${title} ${plan.name}.pdf`} />{tab("kabel", "Kabelliste")}{tab("abschnitte", "Packliste je Abschnitt")}</>}
    >
      {art === "kabel" ? <CableBody cables={cables} /> : (
        <SectionBody sections={sections.map((x) => {
          const rows = packing.get(x.id)!.map((r) => ({ ...r, storage: (r.articleId && byId.get(r.articleId)?.storage) || null }));
          return { ...x, rows, kg: rows.reduce((n, r) => n + (r.articleId ? (byId.get(r.articleId)?.weightKg ?? 0) * r.qty : 0), 0) };
        })} />
      )}
    </DocSheet>
  );
}
