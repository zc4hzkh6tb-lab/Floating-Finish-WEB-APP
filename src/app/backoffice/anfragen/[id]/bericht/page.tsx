import { notFound } from "next/navigation";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { mailTo, projectHead } from "@/lib/project";
import { DocSheet } from "@/components/docs/DocSheet";
import { ReportBody } from "@/components/docs/content";
import { loadDocLook } from "@/lib/docDesignDb";
import { DocControls, projectShown } from "../../../DocControls";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bericht" };

/** Abschlussbericht für den Veranstalter: Zahlen, Highlights, Links, Ablauf. */
export default async function ReportPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kopf?: string }> }) {
  await requireArea("jobs");
  const { id } = await params;
  const [head, look, rundown] = await Promise.all([projectHead(id), loadDocLook(), prisma.rundownItem.findMany({ where: { bookingId: id }, orderBy: [{ date: "asc" }, { sortOrder: "asc" }] })]);
  if (!head) notFound();
  const m = await mailTo(id);
  const mail = { bookingId: id, to: m.to, subject: `Bericht: ${head.b.eventName}`, filename: `Bericht #${head.b.number}.pdf`, body: `${m.greeting}\n\nanbei erhalten Sie unseren Bericht zu ${head.b.eventName}.` };
  const shown = projectShown(look, "bericht", (await searchParams).kopf);
  const date = new Date().toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" });
  return (
    <DocSheet
      doc="bericht"
      look={look}
      title={`Bericht: ${head.b.eventName}`}
      meta={[`Projekt #${head.b.number}`, `Stand ${date}`]}
      vars={{ nummer: `#${head.b.number}`, datum: date }}
      recipient={head.recipient}
      project={head.project}
      showProject={shown}
      controls={<DocControls back={`/backoffice/anfragen/${id}?tab=sendung`} backLabel={`Projekt #${head.b.number}`} href={`/backoffice/anfragen/${id}/bericht`} shown={shown} mail={mail} />}
    >
      <ReportBody r={{ views: head.b.reportViews, peak: head.b.reportPeak, text: head.b.reportText, links: head.b.reportLinks, rundown }} />
    </DocSheet>
  );
}
