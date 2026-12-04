import { notFound } from "next/navigation";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { RUNDOWN_KINDS } from "@/lib/show";
import { PrintButton } from "../../../PrintButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sendeablauf" };

/** Sendeablauf groß für die Regie (Querformat geeignet). */
export default async function RundownPrint({ params }: { params: Promise<{ id: string }> }) {
  await requireArea("jobs");
  const { id } = await params;
  const b = await prisma.bookingRequest.findUnique({ where: { id }, include: { rundown: { orderBy: [{ date: "asc" }, { sortOrder: "asc" }] } } });
  if (!b) notFound();
  const days = [...new Set(b.rundown.map((r) => r.date?.toISOString().slice(0, 10) ?? ""))];
  return (
    <div className="mx-auto min-h-screen max-w-4xl bg-white p-8 text-black print:p-0">
      <div className="flex items-start justify-between">
        <div><h1 className="text-2xl font-bold">Sendeablauf · {b.eventName}</h1><p className="text-sm">Projekt #{b.number} · {b.eventLocation}</p></div>
        <PrintButton back={`/backoffice/anfragen/${b.id}?tab=sendung`} backLabel={`Job #${b.number}`} />
      </div>
      {days.map((d) => (
        <div key={d} className="mt-6 break-inside-avoid">
          {d && <h2 className="border-b-2 border-black text-lg font-bold">{new Date(d).toLocaleDateString("de-DE", { weekday: "long", day: "2-digit", month: "long", year: "numeric", timeZone: "UTC" })}</h2>}
          <table className="w-full text-base">
            <tbody>
              {b.rundown.filter((r) => (r.date?.toISOString().slice(0, 10) ?? "") === d).map((r) => (
                <tr key={r.id} className="border-b border-neutral-300 align-top">
                  <td className="w-20 py-2 font-mono text-lg font-bold">{r.time ?? ""}</td>
                  <td className="w-3 py-2"><span className="block h-6 w-2" style={{ background: RUNDOWN_KINDS[r.kind]?.color }} /></td>
                  <td className="py-2 pl-2"><div className="text-lg font-semibold">{r.title}</div>{r.note && <div className="text-sm">{r.note}</div>}</td>
                  <td className="w-36 py-2 text-right text-sm">{RUNDOWN_KINDS[r.kind]?.label}{r.durationMin ? <div>{r.durationMin} min</div> : null}</td>
                  <td className="w-8 py-2 text-right">☐</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {b.rundown.length === 0 && <p className="mt-6">Noch kein Ablauf hinterlegt.</p>}
    </div>
  );
}
