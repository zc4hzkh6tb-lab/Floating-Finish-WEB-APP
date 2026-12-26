import Link from "next/link";
import { headers } from "next/headers";
import { requireUser } from "@/lib/auth";
import { calendarGroups, calendarPrefs, loadCalendar, todayDe, utcDay } from "@/lib/calendar";
import { SERIES_KEY } from "@/lib/calendarShared";
import { fmtDay } from "@/lib/labels";
import { CalendarFilter } from "@/components/calendar/CalendarFilter";
import { CalendarList, MonthGrid, monthLabel } from "@/components/calendar/CalendarViews";
import { CalendarSubscribe } from "@/components/calendar/CalendarSubscribe";
import { monthRange } from "@/components/calendar/month";

export const dynamic = "force-dynamic";
export const metadata = { title: "Kalender" };

export default async function KalenderPage({ searchParams }: { searchParams: Promise<{ monat?: string; tag?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const m = monthRange(sp.monat, sp.tag);
  const prefs = calendarPrefs(user);
  const [groups, items, host] = [await calendarGroups(), await loadCalendar(user, { from: m.from, to: m.to, ...prefs }), (await headers()).get("host") ?? ""];
  const legend = [...groups, { id: SERIES_KEY, name: "Serientermine", color: "#f59e0b" }];
  const day = m.selected ? utcDay(m.selected) : null;
  const end = new Date(Date.UTC(m.month.getUTCFullYear(), m.month.getUTCMonth() + 1, 0));
  // Ohne gewählten Tag: der ganze Monat, im laufenden Monat ab heute
  const start = m.key === m.today.slice(0, 7) ? todayDe() : m.month;
  const list = items.filter((i) => (day ? i.date <= day && i.endDate >= day : i.endDate >= start && i.date <= end));
  return (
    <div className="mx-4 mt-4 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Kalender</h1>
        <Link href={`/app/kalender/termin${m.selected ? `?tag=${m.selected}` : ""}`} className="btn-primary !px-3 !py-2 text-sm">+ Termin</Link>
      </div>
      <CalendarFilter {...prefs} groups={legend} />
      <div className="flex items-center justify-between">
        <Link href={`?monat=${m.prev}`} scroll={false} className="btn-ghost" aria-label="Vorheriger Monat">←</Link>
        <Link href="/app/kalender" className="font-semibold">{monthLabel(m.month)}</Link>
        <Link href={`?monat=${m.next}`} scroll={false} className="btn-ghost" aria-label="Nächster Monat">→</Link>
      </div>
      <MonthGrid items={items} month={m.month} today={m.today} selected={m.selected} base="/app" dense dayHref={(d) => `?monat=${m.key}${d === m.selected ? "" : `&tag=${d}`}`} />
      <div>
        <h2 className="mb-2 font-bold">{day ? fmtDay(day) : `Termine im ${monthLabel(m.month)}`}</h2>
        {list.length ? <CalendarList items={list} base="/app" months={false} /> : <p className="text-sm text-neutral-500">Keine Termine.</p>}
      </div>
      <CalendarSubscribe host={host} token={user.icalToken} groups={legend} />
    </div>
  );
}
