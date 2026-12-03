import { requireArea } from "@/lib/gate";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { saveOrganizer } from "./actions";
import { Card, L, NewTitle, Page, SaveButton } from "../ui";
import { RowLink } from "../RowLink";

export const dynamic = "force-dynamic";
export const metadata = { title: "Veranstalter" };

type SP = { q?: string; sort?: string; inaktiv?: string };

export default async function OrganizersPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireArea("kontakte");
  const sp = await searchParams;
  const rows = await prisma.organizer.findMany({
    where: {
      ...(sp.inaktiv ? {} : { active: true }),
      ...(sp.q ? { OR: [{ name: { contains: sp.q, mode: "insensitive" } }, { city: { contains: sp.q, mode: "insensitive" } }, { eventName: { contains: sp.q, mode: "insensitive" } }] } : {}),
    },
    include: { eventLocation: true, bookings: { select: { createdAt: true, status: true }, orderBy: { createdAt: "desc" } } },
  });
  const sort = sp.sort ?? "name";
  rows.sort((a, b) =>
    sort === "ort" ? (a.city ?? "~").localeCompare(b.city ?? "~") : sort === "jobs" ? b.bookings.length - a.bookings.length : sort === "letzter" ? (b.bookings[0]?.createdAt.getTime() ?? 0) - (a.bookings[0]?.createdAt.getTime() ?? 0) : a.name.localeCompare(b.name),
  );
  const th = (k: string, l: string) => <th className="p-3"><Link href={`?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), sort: k })}`} className={sort === k ? "text-amber-400" : "hover:text-white"}>{l} {sort === k ? "▲" : <span className="opacity-30">↕</span>}</Link></th>;
  return (
    <Page title="Veranstalter" intro="Kunden und Vereine. Pro Veranstalter gibt es Geschäftsdaten (Rechnung, Steuer) und Veranstaltungsdaten (wo und wann, Ansprechpartner vor Ort, Zufahrt).">
      <form className="flex flex-wrap gap-2 text-sm">
        <input name="q" defaultValue={sp.q} placeholder="Suche: Name, Ort, Veranstaltung" className="input !w-72" />
        <label className="flex items-center gap-1.5"><input type="checkbox" name="inaktiv" defaultChecked={!!sp.inaktiv} className="size-4 accent-amber-500" />inaktive zeigen</label>
        <button className="btn-ghost">Filtern</button>
      </form>
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-neutral-900 text-xs text-neutral-400"><tr>{th("name", "Veranstalter")}{th("ort", "Sitz")}<th className="p-3">Veranstaltung</th>{th("jobs", "Jobs")}{th("letzter", "Letzte Anfrage")}</tr></thead>
          <tbody>
            {rows.map((o) => (
              <RowLink key={o.id} href={`/backoffice/veranstalter/${o.id}`} className={`border-t border-neutral-800 ${o.active ? "" : "opacity-50"}`}>
                <td className="p-3"><div className="font-medium">{o.name}</div><div className="text-xs text-neutral-500">{[o.customerNo && `Kd.-Nr. ${o.customerNo}`, o.contactName].filter(Boolean).join(" · ")}</div></td>
                <td className="p-3">{[o.zip, o.city].filter(Boolean).join(" ") || "–"}</td>
                <td className="p-3">{o.eventName ?? "–"}<div className="text-xs text-neutral-500">{[o.eventLocation?.name, o.eventMonth].filter(Boolean).join(" · ")}</div></td>
                <td className="p-3">{o.bookings.length}</td>
                <td className="p-3">{o.bookings[0]?.createdAt.toLocaleDateString("de-DE") ?? "–"}</td>
              </RowLink>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-neutral-500">Keine Veranstalter.</td></tr>}
          </tbody>
        </table>
      </div>
      <Card>
        <NewTitle>Veranstalter anlegen</NewTitle>
        <form action={saveOrganizer} className="flex flex-wrap items-end gap-3">
          <L label="Name" className="min-w-64 flex-1"><input name="name" className="input" required /></L>
          <SaveButton label="Anlegen" />
        </form>
      </Card>
    </Page>
  );
}
