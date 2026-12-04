import { notFound } from "next/navigation";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { mailTo, projectHead } from "@/lib/project";
import { DocHeader, DocShell } from "../../../DocHeader";

export const dynamic = "force-dynamic";
export const metadata = { title: "Technik-Protokoll" };

export default async function TechProtocol({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kopf?: string }> }) {
  await requireArea("jobs");
  const { id } = await params;
  const showProject = (await searchParams).kopf !== "0";
  const [head, s, checks] = await Promise.all([projectHead(id), getSettings(), prisma.techCheck.findMany({ where: { bookingId: id }, orderBy: { at: "asc" } })]);
  if (!head) notFound();
  const m = await mailTo(id);
  const mail = { bookingId: id, to: m.to, subject: `Technik-Protokoll: ${head.b.eventName}`, filename: `Technik-Protokoll #${head.b.number}.pdf`, body: `${m.greeting}\n\nanbei erhalten Sie das Technik-Protokoll zu ${head.b.eventName}.` };
  return (
    <DocShell s={s}>
      <DocHeader s={s} recipient={head.recipient} title="Technik-Protokoll" meta={<>Projekt #{head.b.number}<br />Stand {new Date().toLocaleDateString("de-DE")}</>} project={head.project} showProject={showProject} back={`/backoffice/anfragen/${id}?tab=sendung`} backLabel={`Projekt #${head.b.number}`} toggleHref={`/backoffice/anfragen/${id}/protokoll${showProject ? "?kopf=0" : ""}`} mail={mail} />
      <p className="mt-6">Vor Ort wurden folgende Prüfungen durchgeführt und Messwerte festgehalten:</p>
      {checks.map((c) => {
        const items = (c.items as { label: string; ok: boolean }[] | null) ?? [];
        return (
          <div key={c.id} className="mt-5 break-inside-avoid">
            <h2 className="border-b-2 border-black font-bold">Prüfung {c.at.toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short" })} · {c.by}</h2>
            <div className="mt-2 grid grid-cols-4 gap-2 text-sm">
              <div><div className="text-xs text-neutral-500">Verbindung</div>{c.connection ?? "–"}</div>
              <div><div className="text-xs text-neutral-500">Upload</div>{c.uploadMbps != null ? `${c.uploadMbps} Mbit/s` : "–"}</div>
              <div><div className="text-xs text-neutral-500">Download</div>{c.downloadMbps != null ? `${c.downloadMbps} Mbit/s` : "–"}</div>
              <div><div className="text-xs text-neutral-500">Ping</div>{c.pingMs != null ? `${c.pingMs} ms` : "–"}</div>
            </div>
            <table className="mt-2 w-full text-sm"><tbody>{items.map((x) => <tr key={x.label} className="border-b border-neutral-300"><td className="py-1">{x.label}</td><td className="w-24 text-right font-semibold">{x.ok ? "✓ in Ordnung" : "✗ offen"}</td></tr>)}</tbody></table>
            {c.notes && <p className="mt-2 whitespace-pre-line text-sm">Bemerkungen: {c.notes}</p>}
          </div>
        );
      })}
      {checks.length === 0 && <p className="mt-4">Noch keine Prüfung erfasst.</p>}
      <div className="mt-16 grid grid-cols-2 gap-12 text-xs"><div className="border-t border-black pt-1">{s.firma_name} (Datum, Unterschrift)</div><div className="border-t border-black pt-1">Veranstalter (Datum, Unterschrift)</div></div>
    </DocShell>
  );
}
