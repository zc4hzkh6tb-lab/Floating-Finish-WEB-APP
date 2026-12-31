import { saveAdEvents } from "@/app/backoffice/ad-actions";
import { SaveButton } from "@/app/backoffice/ui";
import { adDates } from "@/lib/ads";
import { textOn } from "@/lib/color";
import { prisma } from "@/lib/db";
import { requireArea } from "@/lib/gate";
import { berlinToday } from "@/lib/tasks";
import { ToolPage, type Search } from "../ui";

const iso = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;

export default async function EventsPage({ searchParams }: { searchParams: Search }) {
  await requireArea("werbung");
  const today = new Date(berlinToday());
  const [events, params] = await Promise.all([
    prisma.seriesEvent.findMany({ where: { OR: [{ date: { gte: today } }, { endDate: { gte: today } }] }, orderBy: [{ date: "asc" }, { name: "asc" }], include: { series: true } }),
    searchParams,
  ]);
  return (
    <ToolPage title="Termine für Werbung" intro="Kreuze an, für welche Veranstaltungen Kunden Werbung anfragen können. Die Liste kommt aus den Serienterminen im Backoffice. Ohne Haken können Kunden einen Zeitraum, die ganze Saison oder „noch offen“ angeben." params={params}>
      {!events.length ? <p className="py-10 text-center text-neutral-400">Keine kommenden Serientermine eingetragen.</p> : (
        <form action={saveAdEvents} className="space-y-4">
          <ul className="divide-y divide-neutral-800 rounded-xl border border-neutral-800">
            {events.map((e) => (
              <li key={`${e.id}-${e.adOffer}`}>
                <input type="hidden" name="shown" value={e.id} />
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-neutral-900">
                  <input type="checkbox" name="on" value={e.id} defaultChecked={e.adOffer} className="size-5 shrink-0 accent-amber-500" />
                  <span className="min-w-0 flex-1"><span className="font-medium">{e.name}</span><span className="block text-neutral-400">{adDates(iso(e.date), iso(e.endDate))}, {e.place}</span></span>
                  <span className="shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold" style={{ backgroundColor: e.series.color, color: textOn(e.series.color) }}>{e.series.code}</span>
                </label>
              </li>
            ))}
          </ul>
          <SaveButton />
        </form>
      )}
    </ToolPage>
  );
}
