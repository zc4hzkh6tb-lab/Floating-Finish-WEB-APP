import { notFound } from "next/navigation";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { mailTo, projectHead } from "@/lib/project";
import { DocSheet } from "@/components/docs/DocSheet";
import { ProtocolBody } from "@/components/docs/content";
import { loadDocLook } from "@/lib/docDesignDb";
import { DocControls, projectShown } from "../../../DocControls";

export const dynamic = "force-dynamic";
export const metadata = { title: "Technik-Protokoll" };

export default async function TechProtocol({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kopf?: string }> }) {
  await requireArea("jobs");
  const { id } = await params;
  const [head, look, checks] = await Promise.all([projectHead(id), loadDocLook(), prisma.techCheck.findMany({ where: { bookingId: id }, orderBy: { at: "asc" } })]);
  if (!head) notFound();
  const m = await mailTo(id);
  const mail = { bookingId: id, to: m.to, subject: `Technik-Protokoll: ${head.b.eventName}`, filename: `Technik-Protokoll #${head.b.number}.pdf`, body: `${m.greeting}\n\nanbei erhalten Sie das Technik-Protokoll zu ${head.b.eventName}.` };
  const shown = projectShown(look, "protokoll", (await searchParams).kopf);
  const date = new Date().toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" });
  return (
    <DocSheet
      doc="protokoll"
      look={look}
      title={"Technik-Protokoll"}
      meta={[`Projekt #${head.b.number}`, `Stand ${date}`]}
      vars={{ nummer: `#${head.b.number}`, datum: date }}
      recipient={head.recipient}
      project={head.project}
      showProject={shown}
      controls={<DocControls back={`/backoffice/anfragen/${id}?tab=sendung`} backLabel={`Projekt #${head.b.number}`} href={`/backoffice/anfragen/${id}/protokoll`} shown={shown} mail={mail} />}
    >
      <ProtocolBody checks={checks.map((c) => ({ ...c, at: c.at.toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short" }), items: (c.items as { label: string; ok: boolean }[] | null) ?? [] }))} />
    </DocSheet>
  );
}
