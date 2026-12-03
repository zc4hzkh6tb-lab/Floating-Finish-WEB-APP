import { planArea, requireArea } from "@/lib/gate";
import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { categoryTree } from "@/lib/articles";
import { cableList, sectionPacking, type PlanData } from "@/lib/plan";
import { PrintButton } from "../../../PrintButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Planliste" };

export default async function PlanList({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ art?: string }> }) {
  const { id } = await params;
  const { art = "kabel" } = await searchParams;
  await requireArea(await planArea(id));
  const [plan, s, tree, arts] = await Promise.all([
    prisma.plan.findUnique({ where: { id }, include: { booking: { include: { days: { orderBy: { date: "asc" } } } } } }),
    getSettings(),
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
  const head = (
    <>
      <div className="flex items-start justify-between">
        <div className="text-xs text-neutral-600">{s.firma_name}</div>
        <div className="flex items-center gap-2 print:hidden">{tab("kabel", "Kabelliste")}{tab("abschnitte", "Packliste je Abschnitt")}<PrintButton back={`/backoffice/plaene/${plan.id}`} backLabel="Zum Plan" /></div>
      </div>
      <h1 className="mt-6 text-xl font-bold">{art === "kabel" ? "Kabelliste" : "Packliste je Abschnitt"} · {plan.name}</h1>
      {plan.booking && <p className="text-xs text-neutral-600">Job #{plan.booking.number} {plan.booking.eventName} · {plan.booking.eventLocation} · {plan.booking.days.map((x) => x.date.toLocaleDateString("de-DE", { timeZone: "UTC" })).join(", ")}</p>}
    </>
  );
  return (
    <div className="mx-auto min-h-screen max-w-4xl bg-white px-10 py-10 text-[13px] text-black print:p-0">
      {head}
      {art === "kabel" ? (
        <>
          <table className="mt-6 w-full">
            <thead>
              <tr className="border-b-2 border-black text-left">
                <th className="py-1">Label</th><th>Art</th><th>Von</th><th>Nach</th><th className="text-right">Länge</th><th>Kabel aus Inventar</th><th>Abschnitt</th>
              </tr>
            </thead>
            <tbody>
              {cables.map((c) => (
                <tr key={c.line.id} className="border-b border-neutral-300 align-top">
                  <td className="py-1.5 font-mono font-bold">{c.label}</td>
                  <td className="py-1.5"><span className="mr-1 inline-block h-1 w-4 align-middle" style={{ background: c.line.color }} />{c.type}</td>
                  <td className="py-1.5">{c.from}</td>
                  <td className="py-1.5">{c.to}</td>
                  <td className="py-1.5 text-right whitespace-nowrap">{c.meters != null ? `${c.meters} m` : "–"}</td>
                  <td className="py-1.5">{c.article ? <>{c.article.number} {c.article.name}{c.suggested && <span className="text-neutral-500"> (Vorschlag)</span>}</> : <span className="text-neutral-500">kein passendes</span>}</td>
                  <td className="py-1.5">{c.section && <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-full" style={{ background: c.section.color }} />{c.section.name}</span>}</td>
                </tr>
              ))}
              {cables.length === 0 && <tr><td colSpan={7} className="py-4 text-center text-neutral-500">Im Plan sind noch keine Kabel gezeichnet.</td></tr>}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-neutral-600">
            Länge aus dem Plan gemessen und aufgerundet (±1 m), sofern ein Maßstab gesetzt ist; feste Längen haben Vorrang. Gesamt: {cables.reduce((n, c) => n + (c.meters ?? 0), 0)} m in {cables.length} Kabeln.
          </p>
        </>
      ) : (
        sections.map((sec) => {
          const rows = packing.get(sec.id)!;
          const kg = rows.reduce((n, r) => n + (r.articleId ? (byId.get(r.articleId)?.weightKg ?? 0) * r.qty : 0), 0);
          return (
            <div key={sec.id} className="mt-6 break-inside-avoid">
              <h2 className="flex items-center gap-2 border-b-2 border-black text-sm font-bold"><span className="size-3 rounded-full" style={{ background: sec.color }} />{sec.name}<span className="ml-auto font-normal text-neutral-600">{kg ? `ca. ${kg.toLocaleString("de-DE", { maximumFractionDigits: 1 })} kg` : ""}</span></h2>
              <table className="w-full">
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.key} className="border-b border-neutral-300">
                      <td className="w-6 py-1"><span className="inline-block size-3.5 border border-black" /></td>
                      <td className="w-12 text-right font-semibold">{r.qty}×</td>
                      <td className="w-14 pl-2 font-mono text-xs">{r.number}</td>
                      <td className="pl-2">{r.name}</td>
                      <td className="text-xs text-neutral-600">{r.articleId ? byId.get(r.articleId)?.storage : ""}</td>
                      <td className="text-right text-xs text-neutral-600">{r.source.join(", ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })
      )}
      {art !== "kabel" && sections.length === 0 && <p className="mt-6 text-neutral-500">Im Plan sind noch keine Geräte oder Kabel hinterlegt. Klicke ein Symbol an und trage unter „Geräte an dieser Position“ ein, was dort steht.</p>}
    </div>
  );
}
