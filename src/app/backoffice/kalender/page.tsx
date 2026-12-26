import Link from "next/link";
import { headers } from "next/headers";
import { requireArea } from "@/lib/gate";
import { calendarGroups, calendarPrefs, loadCalendar, utcDay } from "@/lib/calendar";
import { SERIES_KEY } from "@/lib/calendarShared";
import { fmtDay } from "@/lib/labels";
import { rank } from "@/lib/perms";
import { importCalendarEvents } from "@/app/calendar-actions";
import { CalendarFilter } from "@/components/calendar/CalendarFilter";
import { CalendarList, MonthGrid, monthLabel } from "@/components/calendar/CalendarViews";
import { CalendarSubscribe } from "@/components/calendar/CalendarSubscribe";
import { monthRange } from "@/components/calendar/month";
import { Card, NewTitle, Page, SaveButton } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Kalender" };

type Search = { monat?: string; tag?: string; jahr?: string; import?: string; doppelt?: string; unlesbar?: string };

export default async function KalenderPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { user, level } = await requireArea("jobs");
  const sp = await searchParams;
  const m = monthRange(sp.monat, sp.tag);
  const year = sp.jahr && /^\d{4}$/.test(sp.jahr) ? Number(sp.jahr) : null;
  const prefs = calendarPrefs(user);
  const range = year ? { from: new Date(Date.UTC(year, 0, 1)), to: new Date(Date.UTC(year, 11, 31)) } : { from: m.from, to: m.to };
  const [groups, items] = await Promise.all([calendarGroups(), loadCalendar(user, { ...range, ...prefs })]);
  const host = (await headers()).get("host") ?? "";
  const legend = [...groups, { id: SERIES_KEY, name: "Serientermine", color: "#f59e0b" }];
  const canEdit = rank(level) >= rank("REQUEST");
  // Bei reinem Leserecht sind Formulare im Backoffice gesperrt, private Termine gehen dann über die App
  const newHref = `${canEdit ? "/backoffice" : "/app"}/kalender/termin${m.selected ? `?tag=${m.selected}` : ""}`;
  const thisYear = Number(m.today.slice(0, 4));
  const day = !year && m.selected ? utcDay(m.selected) : null;
  const tab = (on: boolean) => `btn-ghost !py-1.5 text-sm ${on ? "!border-amber-500 text-amber-300" : ""}`;
  return (
    <Page
      title="Kalender"
      actions={
        <>
          <Link href="/backoffice/kalender" className={tab(!year)}>Monat</Link>
          {[thisYear, thisYear + 1].map((y) => <Link key={y} href={`?jahr=${y}`} className={tab(year === y)}>Liste {y}</Link>)}
          <Link href={newHref} className="btn-primary !px-4 !py-1.5 text-sm">+ Termin</Link>
        </>
      }
    >
      {sp.import !== undefined && (
        <p className="rounded-lg border border-emerald-700 bg-emerald-950/50 px-3 py-2 text-sm text-emerald-100">
          {Number(sp.import) || 0} Termine übernommen, {Number(sp.doppelt) || 0} schon vorhanden, {Number(sp.unlesbar) || 0} Zeilen nicht lesbar.
        </p>
      )}
      <CalendarFilter {...prefs} groups={legend} />
      {year ? (
        items.length ? <CalendarList items={items} base="/backoffice" /> : <p className="text-sm text-neutral-500">Keine Termine in {year}.</p>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <Link href={`?monat=${m.prev}`} scroll={false} className="btn-ghost !py-1.5" aria-label="Vorheriger Monat">←</Link>
            <Link href={`?monat=${m.next}`} scroll={false} className="btn-ghost !py-1.5" aria-label="Nächster Monat">→</Link>
            <Link href="/backoffice/kalender" className="btn-ghost !py-1.5">Heute</Link>
            <h2 className="ml-2 text-lg font-semibold">{monthLabel(m.month)}</h2>
          </div>
          <MonthGrid items={items} month={m.month} today={m.today} selected={m.selected} base="/backoffice" dayHref={(d) => `?monat=${m.key}${d === m.selected ? "" : `&tag=${d}`}`} />
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-400">
            <span><span className="rounded bg-emerald-500 px-1.5 text-black">★ gefüllt</span> eigener Einsatz</span>
            <span>gestrichelter Rand: Anfrage oder Angebot</span>
            <span>schraffiert: fremde Veranstaltung ohne Auftrag</span>
          </p>
          {day && (
            <Card title={fmtDay(day)}>
              <CalendarList items={items.filter((i) => i.date <= day && i.endDate >= day)} base="/backoffice" months={false} />
              <Link href={newHref} className="mt-3 inline-block text-sm text-amber-400 hover:underline">+ Termin an diesem Tag</Link>
            </Card>
          )}
        </>
      )}
      <CalendarSubscribe host={host} token={user.icalToken} groups={legend} />
      {canEdit && (
        <Card>
          <NewTitle>Liste einfügen</NewTitle>
          <p className="mb-2 text-sm text-neutral-400">Viele Termine auf einmal, z. B. alle fremden Veranstaltungen eines Jahres. Schon vorhandene Termine werden übersprungen.</p>
          <form action={importCalendarEvents} className="space-y-2">
            <select name="groupId" defaultValue={groups.find((g) => g.external)?.id} className="input" aria-label="Gruppe">{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
            <textarea name="rows" rows={5} required className="input font-mono text-xs" aria-label="Termine" placeholder={"Eine Zeile je Termin: Datum; Name; Ort\n13.06.2027; Trecker-Treck Musterdorf; 12345 Musterdorf\n20.06.2027-21.06.2027; Pulling Beispielstadt; Beispielstadt"} />
            <SaveButton label="Importieren" />
          </form>
        </Card>
      )}
    </Page>
  );
}
