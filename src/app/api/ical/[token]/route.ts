import { prisma } from "@/lib/db";
import { loadCalendar, todayDe } from "@/lib/calendar";
import { CAL_VIEWS, SERIES_KEY, type CalView } from "@/lib/calendarShared";
import { buildIcs, type IcsEvent } from "@/lib/ics";

export const dynamic = "force-dynamic";

const NAMES: Record<CalView, string> = { jobs: "Einsätze", meine: "Meine Termine", alle: "Alle Termine" };

/** Kalender-Abo. Ohne Angabe nur die eigenen Einsätze; ?umfang=meine|alle erweitert, ?gruppe=<id> liefert eine einzelne Gruppe. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const user = await prisma.user.findUnique({ where: { icalToken: token } });
  if (!user || !user.active) return new Response("Nicht gefunden", { status: 404 });

  const q = new URL(req.url).searchParams;
  const gruppe = q.get("gruppe") || undefined;
  const group = gruppe && gruppe !== SERIES_KEY ? await prisma.calendarGroup.findFirst({ where: { id: gruppe, active: true } }) : null;
  if (gruppe && gruppe !== SERIES_KEY && !group) return new Response("Nicht gefunden", { status: 404 });
  const view: CalView = gruppe ? "alle" : CAL_VIEWS.find(([k]) => k === q.get("umfang"))?.[0] ?? "jobs";

  const today = todayDe();
  const at = (years: number) => new Date(Date.UTC(today.getUTCFullYear() + years, today.getUTCMonth(), today.getUTCDate()));
  const items = await loadCalendar(user, { from: at(-1), to: at(3), view, group: gruppe });
  const events: IcsEvent[] = [];
  for (const i of items) {
    // Offene Personalanfragen nur in den erweiterten Abos, dort als „angefragt“
    if (view === "jobs" && i.tentative) continue;
    const mine = i.kind === "job" && i.own;
    events.push({
      uid: i.timeId ? `time-${i.timeId}` : mine ? `${i.staffRequestId}-${i.dayId}` : i.key,
      title: mine ? `${i.tentative ? "Angefragt: " : view === "alle" ? "★ " : ""}${i.title} – ${i.sub?.split(" · angefragt")[0]}` : i.title,
      date: i.date,
      endDate: i.endDate,
      startTime: i.startTime,
      endTime: i.endTime,
      place: i.place,
      description: [i.sub, i.notes].filter(Boolean).join("\n"),
      category: i.category,
      tentative: i.tentative,
      free: i.external || (i.kind === "job" && !i.own),
    });
    if (mine && i.dayId)
      for (const t of i.times ?? []) events.push({ uid: `time-${t.id}`, title: `${t.label} – ${i.title}`, date: i.date, startTime: t.time, endTime: t.endTime, place: i.place, description: t.note, category: i.category });
  }
  const name = group ? group.name : gruppe ? "Serientermine" : `${NAMES[view]} ${user.name}`;
  return new Response(buildIcs(name, events, group?.color), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-store" } });
}
