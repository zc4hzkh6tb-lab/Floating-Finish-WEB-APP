import { notFound } from "next/navigation";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { mailTo, projectHead } from "@/lib/project";
import { RUNDOWN_KINDS } from "@/lib/show";
import { DocHeader, DocShell } from "../../../DocHeader";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bericht" };

/** Abschlussbericht für den Veranstalter: Zahlen, Highlights, Links, Ablauf. */
export default async function ReportPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kopf?: string }> }) {
  await requireArea("jobs");
  const { id } = await params;
  const showProject = (await searchParams).kopf !== "0";
  const [head, s, rundown] = await Promise.all([projectHead(id), getSettings(), prisma.rundownItem.findMany({ where: { bookingId: id }, orderBy: [{ date: "asc" }, { sortOrder: "asc" }] })]);
  if (!head) notFound();
  const m = await mailTo(id);
  const mail = { bookingId: id, to: m.to, subject: `Bericht: ${head.b.eventName}`, filename: `Bericht #${head.b.number}.pdf`, body: `${m.greeting}\n\nanbei erhalten Sie unseren Bericht zu ${head.b.eventName}.` };
  const b = head.b;
  const n = (x: number | null) => (x != null ? x.toLocaleString("de-DE") : "–");
  return (
    <DocShell s={s}>
      <DocHeader s={s} recipient={head.recipient} title={`Bericht: ${b.eventName}`} meta={<>Projekt #{b.number}<br />Stand {new Date().toLocaleDateString("de-DE")}</>} project={head.project} showProject={showProject} back={`/backoffice/anfragen/${id}?tab=sendung`} backLabel={`Projekt #${b.number}`} toggleHref={`/backoffice/anfragen/${id}/bericht${showProject ? "?kopf=0" : ""}`} mail={mail} />
      <p className="mt-6">Sehr geehrte Damen und Herren,<br />vielen Dank für die Zusammenarbeit. Hier die wichtigsten Zahlen und Eindrücke vom Livestream:</p>
      <div className="mt-6 grid grid-cols-2 gap-4">
        <div className="rounded border-2 border-black p-4 text-center"><div className="text-3xl font-bold">{n(b.reportViews)}</div><div className="text-sm">Aufrufe gesamt</div></div>
        <div className="rounded border-2 border-black p-4 text-center"><div className="text-3xl font-bold">{n(b.reportPeak)}</div><div className="text-sm">Zuschauer gleichzeitig (Spitze)</div></div>
      </div>
      {b.reportText && <><h2 className="mt-6 border-b-2 border-black font-bold">Highlights</h2><p className="mt-2 whitespace-pre-line">{b.reportText}</p></>}
      {b.reportLinks && <><h2 className="mt-6 border-b-2 border-black font-bold">Aufzeichnung & Links</h2><ul className="mt-2 list-disc pl-5">{b.reportLinks.split("\n").filter((x) => x.trim()).map((l) => <li key={l} className="break-all">{l.trim()}</li>)}</ul></>}
      {rundown.length > 0 && (
        <>
          <h2 className="mt-6 border-b-2 border-black font-bold">Übertragen</h2>
          <ul className="mt-2 columns-2 text-sm">{rundown.filter((r) => r.kind !== "PAUSE").map((r) => <li key={r.id}>{r.time ? `${r.time} ` : ""}{r.title} <span className="text-neutral-500">({RUNDOWN_KINDS[r.kind]?.label})</span></li>)}</ul>
        </>
      )}
      <p className="mt-8">Wir freuen uns auf das nächste Mal!<br />Mit freundlichen Grüßen<br />{s.firma_name}</p>
    </DocShell>
  );
}
