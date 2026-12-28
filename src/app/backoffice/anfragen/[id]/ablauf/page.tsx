import { notFound } from "next/navigation";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { projectHead } from "@/lib/project";
import { DocSheet } from "@/components/docs/DocSheet";
import { RundownBody } from "@/components/docs/content";
import { loadDocLook } from "@/lib/docDesignDb";
import { DocControls, projectShown } from "../../../DocControls";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sendeablauf" };

/** Sendeablauf groß für die Regie. */
export default async function RundownPrint({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kopf?: string }> }) {
  await requireArea("jobs");
  const { id } = await params;
  const [head, look, rows] = await Promise.all([projectHead(id), loadDocLook(), prisma.rundownItem.findMany({ where: { bookingId: id }, orderBy: [{ date: "asc" }, { sortOrder: "asc" }] })]);
  if (!head) notFound();
  const shown = projectShown(look, "ablauf", (await searchParams).kopf);
  const date = new Date().toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" });
  return (
    <DocSheet
      doc="ablauf"
      look={look}
      title={`Sendeablauf · ${head.b.eventName}`}
      meta={[`Projekt #${head.b.number}`, `Stand ${date}`]}
      vars={{ nummer: `#${head.b.number}`, datum: date }}
      recipient={head.recipient}
      project={head.project}
      showProject={shown}
      controls={<DocControls back={`/backoffice/anfragen/${id}?tab=sendung`} backLabel={`Job #${head.b.number}`} filename={`Sendeablauf #${head.b.number}.pdf`} href={`/backoffice/anfragen/${id}/ablauf`} shown={shown} />}
    >
      <RundownBody rows={rows.map((r) => ({ ...r, day: r.date?.toISOString().slice(0, 10) ?? "" }))} />
    </DocSheet>
  );
}
