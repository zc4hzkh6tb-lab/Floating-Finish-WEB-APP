"use client";

import { useOptimistic, useTransition } from "react";
import { setCalendarPrefs } from "@/app/calendar-actions";
import { CAL_VIEWS, type CalView } from "@/lib/calendarShared";

type Props = { view: CalView; hidden: string[]; groups?: { id: string; name: string; color: string }[] };

/** Umschalter „nur meine Jobs / meine Termine / alle“ und Ein- und Ausblenden der Gruppen. Die Wahl wird je Nutzer gespeichert. */
export function CalendarFilter({ view, hidden, groups = [] }: Props) {
  const [pending, start] = useTransition();
  const [cur, setCur] = useOptimistic({ view, hidden });
  const apply = (p: Partial<{ view: CalView; hidden: string[] }>) =>
    start(async () => {
      setCur({ ...cur, ...p });
      await setCalendarPrefs(p);
    });
  return (
    <div className={`space-y-2 ${pending ? "opacity-70" : ""}`}>
      <div className="grid max-w-md grid-cols-3 gap-1 rounded-xl border border-neutral-800 p-1" role="group" aria-label="Welche Termine anzeigen">
        {CAL_VIEWS.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={cur.view === k} onClick={() => apply({ view: k })} className={`rounded-lg px-2 py-2 text-xs font-semibold ${cur.view === k ? "bg-amber-500 text-black" : "text-neutral-300 hover:bg-neutral-800"}`}>
            {label}
          </button>
        ))}
      </div>
      {groups.length > 0 && cur.view !== "jobs" && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Kalendergruppen">
          {groups.map((g) => {
            const on = !cur.hidden.includes(g.id);
            return (
              <button key={g.id} type="button" aria-pressed={on} onClick={() => apply({ hidden: on ? [...cur.hidden, g.id] : cur.hidden.filter((x) => x !== g.id) })} className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${on ? "border-neutral-600 text-neutral-200" : "border-neutral-800 text-neutral-500 line-through"}`}>
                <span className="size-2.5 rounded-full" style={{ background: on ? g.color : "transparent", boxShadow: `inset 0 0 0 1.5px ${g.color}` }} />
                {g.name}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
