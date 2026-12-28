import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDay } from "@/lib/labels";
import { acceptStaffRequest, declineStaffRequest } from "./actions";
import { calendarPrefs, loadCalendar, todayDe } from "@/lib/calendar";
import { CalendarFilter } from "@/components/calendar/CalendarFilter";
import { CalendarList } from "@/components/calendar/CalendarViews";
import { Box, Empty, H } from "./ui";

export const dynamic = "force-dynamic";

export default async function AppStart() {
  const user = await requireUser();
  const open = await prisma.staffRequest.findMany({
    where: { userId: user.id, status: "OFFEN" },
    include: { booking: true, days: { include: { day: true } } },
    orderBy: { createdAt: "desc" },
  });
  const damages = await prisma.damageNotice.findMany({ where: { userId: user.id, seenAt: null }, orderBy: { createdAt: "desc" }, take: 5, select: { report: { select: { id: true, text: true, reportedBy: true, article: { select: { name: true } } } } } });
  const sortedDays = (r: (typeof open)[number]) => r.days.map((d) => d.day).sort((a, b) => +a.date - +b.date);
  const prefs = calendarPrefs(user);
  const today = todayDe();
  const upcoming = await loadCalendar(user, { from: today, to: new Date(+today + 365 * 86400000), ...prefs });
  const shown = upcoming.slice(0, 15);

  return (
    <div>
      <div className="mx-4 mt-4 grid grid-cols-2 gap-2">
        <Link href="/app/karte" className="btn-ghost text-center">🗺️ Karte</Link>
        <Link href="/app/notizen" className="btn-ghost text-center">📝 Notizen</Link>
        <Link href="/app/verfuegbarkeit" className="btn-ghost text-center">📅 Verfügbarkeit</Link>
        <Link href="/app/schaden" className="btn-ghost text-center text-red-300">⚠ Schaden melden</Link>
      </div>
      {damages.map(({ report: r }) => (
        <Link key={r.id} href={`/app/schaden/${r.id}`} className="mx-4 mt-3 block rounded-xl border border-red-700 bg-red-600/10 px-3 py-2 text-sm">
          <b className="text-red-300">⚠ Neuer Schaden: {r.article.name}</b>
          <span className="line-clamp-2 text-neutral-300">{r.text}</span>
          <span className="text-xs text-neutral-500">gemeldet von {r.reportedBy}</span>
        </Link>
      ))}
      <H>Offene Anfragen {open.length > 0 && <span className="ml-1 rounded-full bg-amber-500 px-2 py-0.5 text-sm text-black">{open.length}</span>}</H>
      {open.length === 0 && <Empty>Keine offenen Anfragen.</Empty>}
      {open.map((r) => (
        <Box key={r.id} className="border-amber-500/50">
          <Link href={`/app/projekt/${r.bookingId}`} className="block">
            <div className="text-lg font-semibold">{r.booking.eventName}</div>
            <div className="text-sm text-neutral-400">{r.booking.eventLocation}</div>
            <div className="mt-2 text-sm"><span className="text-neutral-500">Aufgabe:</span> {r.task}</div>
            <div className="text-sm"><span className="text-neutral-500">Tage:</span> {sortedDays(r).map((d) => `${fmtDay(d.date)} ${d.startTime}–${d.endTime}`).join(" · ")}</div>
            {r.message && <p className="mt-2 rounded-lg bg-neutral-800 p-2 text-sm">{r.message}</p>}
          </Link>
          <form action={acceptStaffRequest} className="mt-3 space-y-2">
            <input type="hidden" name="id" value={r.id} />
            <input name="note" className="input" placeholder="Anmerkung (optional)" />
            <div className="grid grid-cols-2 gap-2">
              <button formAction={acceptStaffRequest} className="rounded-xl bg-emerald-600 py-3 font-semibold text-white">Zusagen</button>
              <button formAction={declineStaffRequest} className="rounded-xl bg-neutral-800 py-3 font-semibold text-neutral-200">Absagen</button>
            </div>
          </form>
        </Box>
      ))}

      <H>Kommende Termine</H>
      <div className="mx-4 space-y-3">
        <CalendarFilter {...prefs} />
        {shown.length === 0 && <p className="text-sm text-neutral-500">Keine kommenden Termine in dieser Ansicht.</p>}
        <CalendarList items={shown} base="/app" />
        <Link href="/app/kalender" className="block text-center text-sm text-amber-400">{upcoming.length > shown.length ? `${upcoming.length - shown.length} weitere im Kalender` : "Zum Kalender"}</Link>
      </div>
    </div>
  );
}
