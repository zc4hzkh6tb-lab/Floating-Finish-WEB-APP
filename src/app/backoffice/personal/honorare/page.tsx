import Link from "next/link";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { eur, fmtDay } from "@/lib/labels";
import { Page } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Honorare" };

/** Honorarübersicht der Freelancer je Monat (zugesagte Einsätze mit Honorar und Fahrtkosten). Druckbar als Abrechnungsliste. */
export default async function FeesPage({ searchParams }: { searchParams: Promise<{ monat?: string; person?: string }> }) {
  await requireArea("personal", "VIEW");
  const sp = await searchParams;
  const now = new Date();
  const month = sp.monat && /^\d{4}-\d{2}$/.test(sp.monat) ? sp.monat : now.toISOString().slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const from = new Date(Date.UTC(y, m - 1, 1));
  const to = new Date(Date.UTC(y, m, 1));
  const reqs = await prisma.staffRequest.findMany({
    where: { status: "ZUGESAGT", days: { some: { day: { date: { gte: from, lt: to } } } }, ...(sp.person ? { userId: sp.person } : {}) },
    include: { user: true, booking: { select: { id: true, number: true, eventName: true, eventLocation: true } }, days: { include: { day: true } } },
    orderBy: { createdAt: "asc" },
  });
  const byUser = new Map<string, typeof reqs>();
  for (const r of reqs) byUser.set(r.userId, [...(byUser.get(r.userId) ?? []), r]);
  const shift = (k: number) => new Date(Date.UTC(y, m - 1 + k, 1)).toISOString().slice(0, 7);
  const label = from.toLocaleDateString("de-DE", { month: "long", year: "numeric", timeZone: "UTC" });
  const total = reqs.reduce((n, r) => n + (r.fee ?? 0) + (r.travelCost ?? 0), 0);
  return (
    <Page
      title={`Honorare ${label}`}
      intro="Zugesagte Einsätze der Freelancer mit Honorar und Fahrtkosten. Honorare trägst du im Job unter „Kalkulation & Rechnungen“ ein (Vorschlag: Tagessatz × Tage)."
      actions={<div className="flex gap-2 print:hidden"><Link href={`?monat=${shift(-1)}`} className="btn-ghost">←</Link><Link href={`?monat=${shift(1)}`} className="btn-ghost">→</Link></div>}
    >
      <p className="text-sm">Summe aller Honorare und Fahrtkosten: <b>{eur(total)}</b></p>
      {byUser.size === 0 && <p className="text-neutral-500">Keine zugesagten Einsätze in diesem Monat.</p>}
      {[...byUser].map(([uid, list]) => {
        const sum = list.reduce((n, r) => n + (r.fee ?? 0) + (r.travelCost ?? 0), 0);
        const missing = list.filter((r) => r.fee == null).length;
        return (
          <div key={uid} className="break-inside-avoid rounded-xl border border-neutral-800 p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">{list[0].user.name}</h2>
              <div className="text-sm">{eur(sum)} {missing > 0 && <span className="text-amber-400">· {missing} ohne Honorar</span>}</div>
            </div>
            <table className="mt-2 w-full text-sm">
              <thead className="text-left text-xs text-neutral-500"><tr><th className="py-1">Job</th><th>Aufgabe</th><th>Tage</th><th className="text-right">Honorar</th><th className="text-right">Fahrt</th></tr></thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id} className="border-t border-neutral-800">
                    <td className="py-1"><Link href={`/backoffice/anfragen/${r.booking.id}?tab=kalkulation`} className="hover:text-amber-400">#{r.booking.number} {r.booking.eventName}</Link></td>
                    <td>{r.task}</td>
                    <td className="text-xs">{r.days.map((d) => d.day.date).sort((a, b) => +a - +b).map((d) => fmtDay(d)).join(", ")}</td>
                    <td className="text-right">{r.fee != null ? eur(r.fee) : "–"}</td>
                    <td className="text-right">{r.travelCost ? eur(r.travelCost) : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-2 text-right text-xs print:hidden"><Link href={`?monat=${month}&person=${uid}`} className="text-amber-400">nur diese Person (zum Drucken)</Link></div>
          </div>
        );
      })}
    </Page>
  );
}
