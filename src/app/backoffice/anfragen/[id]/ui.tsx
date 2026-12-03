import { fmtDay } from "@/lib/labels";
import type { Job } from "./data";

export function Card({ title, children, actions }: { title: string; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-neutral-800 p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{title}</h2>
        {actions}
      </div>
      <div className="space-y-1 text-sm">{children}</div>
    </section>
  );
}

export function R({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-2">
      <span className="text-neutral-500">{k}</span>
      <span>{v === null || v === undefined || v === "" ? "–" : v}</span>
    </div>
  );
}

export function DayChecks({ b, selected }: { b: Job; selected: Set<string> }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1">
      {b.days.map((d) => (
        <label key={d.id} className="flex items-center gap-1.5 text-xs">
          <input type="checkbox" name="dayIds" value={d.id} defaultChecked={selected.has(d.id)} className="size-3.5 accent-amber-500" />
          {fmtDay(d.date)}
        </label>
      ))}
    </div>
  );
}

export const Hidden = ({ id }: { id: string }) => <input type="hidden" name="id" value={id} />;
