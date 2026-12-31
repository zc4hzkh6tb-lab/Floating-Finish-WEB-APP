import Link from "next/link";
import { AD_CLOSED, AD_STATUS, AD_WHEN, type AdEvent, type AdPick } from "@/lib/ads";
import { loadAdSettings } from "@/lib/adsDb";
import { prisma } from "@/lib/db";
import { requireArea } from "@/lib/gate";
import { ToolPage, type Search } from "./ui";

const MAX = 300;

export default async function InquiriesPage({ searchParams }: { searchParams: Search }) {
  await requireArea("werbung");
  const all = (await searchParams).filter === "alle";
  const [list, s] = await Promise.all([
    prisma.adInquiry.findMany({ where: all ? {} : { status: { notIn: AD_CLOSED } }, orderBy: { createdAt: "desc" }, take: MAX }),
    loadAdSettings(),
  ]);
  const pill = (on: boolean) => `rounded-full border px-4 py-1.5 text-sm ${on ? "border-amber-500 bg-amber-500 font-semibold text-black" : "border-neutral-600 text-neutral-300"}`;
  return (
    <ToolPage title="Werbeanfragen">
      {!s.werbung_online && <p className="rounded-lg border border-amber-700 bg-amber-950/40 px-3 py-2 text-sm text-amber-100">Die Werbeseite ist noch nicht freigeschaltet. Kunden sehen sie erst, wenn du sie unter <Link href="/werbetool/einstellungen" className="underline">Einstellungen</Link> einschaltest. Du kannst sie schon ansehen und Probeanfragen senden.</p>}
      <div className="flex gap-2"><Link href="/werbetool" className={pill(!all)}>Offen</Link><Link href="/werbetool?filter=alle" className={pill(all)}>Alle</Link></div>
      {!list.length ? <p className="py-10 text-center text-neutral-400">{all ? "Noch keine Anfragen." : "Keine offenen Anfragen."}</p> : (
        <div className="overflow-x-auto rounded-xl border border-neutral-800">
          <table className="ff-cards w-full text-sm">
            <thead className="text-left text-xs text-neutral-400"><tr>{["Nr.", "Firma", "Werbeflächen", "Wann", "Eingang", "Status"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {list.map((i) => (
                <tr key={i.id} className="border-t border-neutral-800 align-top">
                  <td className="px-3 py-2.5 whitespace-nowrap text-neutral-400">W-{i.number}</td>
                  <td className="ff-main px-3 py-2.5"><Link href={`/werbetool/${i.id}`} className="font-medium text-amber-400 hover:underline">{i.company}</Link><div className="text-neutral-400">{i.contactName}</div></td>
                  <td className="px-3 py-2.5">{(i.slots as AdPick[]).map((p) => p.name).join(", ")}</td>
                  <td className="px-3 py-2.5">{i.whenMode === "TERMINE" ? `${(i.events as AdEvent[]).length} Termin${(i.events as AdEvent[]).length === 1 ? "" : "e"}` : AD_WHEN[i.whenMode]}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{i.createdAt.toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" })}</td>
                  <td className="px-3 py-2.5"><span className={`rounded-full px-2 py-0.5 text-xs whitespace-nowrap ring-1 ${AD_STATUS[i.status]?.style}`}>{AD_STATUS[i.status]?.label ?? i.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {list.length === MAX && <p className="text-xs text-neutral-500">Es werden die neuesten {MAX} Anfragen gezeigt.</p>}
    </ToolPage>
  );
}
