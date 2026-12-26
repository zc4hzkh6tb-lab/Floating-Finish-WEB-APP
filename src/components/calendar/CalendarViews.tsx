import Link from "next/link";
import type { CalItem } from "@/lib/calendar";

export type CalBase = "/app" | "/backoffice";

const DAY = 86400000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const short = (d: Date) => d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
export const monthLabel = (d: Date) => d.toLocaleDateString("de-DE", { month: "long", year: "numeric", timeZone: "UTC" });

function hrefOf(i: CalItem, base: CalBase) {
  if (i.eventId) return `${base}/kalender/termin?id=${i.eventId}`;
  if (i.bookingId) return base === "/app" && i.own ? `/app/projekt/${i.bookingId}` : `/backoffice/anfragen/${i.bookingId}`;
  if (i.kind === "blocked") return "/app/verfuegbarkeit";
  return base === "/backoffice" ? `/backoffice/termine?jahr=${i.date.getUTCFullYear()}` : null;
}

/** Eigene Einsätze sind voll gefüllt, fremde Veranstaltungen schraffiert, alles andere nur getönt. */
function look(i: CalItem): React.CSSProperties {
  if (i.own && !i.tentative) return { background: i.color, color: "#04130d", fontWeight: 600 };
  if (i.external) return { background: `repeating-linear-gradient(135deg, ${i.color}40 0 5px, transparent 5px 10px)`, borderLeft: `3px solid ${i.color}` };
  return { background: `${i.color}30`, borderLeft: `3px ${i.tentative ? "dashed" : "solid"} ${i.color}` };
}

const Wrap = ({ href, children, ...p }: { href: string | null; children: React.ReactNode; className?: string; style?: React.CSSProperties; title?: string }) =>
  href ? <Link href={href} {...p}>{children}</Link> : <div {...p}>{children}</div>;

const when = (i: CalItem) => [+i.endDate > +i.date ? `${short(i.date)} – ${short(i.endDate)}` : "", i.startTime ? `${i.startTime}${i.endTime ? `–${i.endTime}` : ""}` : +i.endDate > +i.date ? "" : i.kind === "blocked" ? "" : "ganztägig"].filter(Boolean).join(" · ");

/** Kalender als Monatsblatt. „dense“ zeigt nur Farbpunkte (Handy), sonst stehen die Termine im Feld. */
export function MonthGrid({ items, month, today, selected, base, dense, dayHref }: { items: CalItem[]; month: Date; today: string; selected?: string; base: CalBase; dense?: boolean; dayHref: (day: string) => string }) {
  const first = new Date(+month - ((month.getUTCDay() + 6) % 7) * DAY);
  const last = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0));
  const weeks = Math.ceil(((+last - +first) / DAY + 1) / 7);
  return (
    <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-neutral-800 bg-neutral-800">
      {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((d) => <div key={d} className="bg-neutral-900 py-1 text-center text-xs text-neutral-400">{d}</div>)}
      {Array.from({ length: weeks * 7 }, (_, n) => {
        const d = new Date(+first + n * DAY);
        const ds = iso(d);
        const list = items.filter((i) => i.date <= d && i.endDate >= d);
        const out = d.getUTCMonth() !== month.getUTCMonth();
        const own = list.some((i) => i.own && !i.tentative);
        const num = <span className={`inline-flex size-6 items-center justify-center rounded-full text-xs ${ds === today ? "bg-amber-500 font-bold text-black" : out ? "text-neutral-600" : "text-neutral-300"}`}>{d.getUTCDate()}</span>;
        if (dense)
          return (
            <Link key={ds} href={dayHref(ds)} scroll={false} aria-label={`${short(d)}, ${list.length} Einträge`} className={`flex h-14 flex-col items-center gap-1 pt-1 ${own ? "bg-emerald-900/70" : "bg-neutral-950"} ${selected === ds ? "ring-2 ring-inset ring-amber-500" : ""}`}>
              {num}
              <span className="flex max-w-full flex-wrap justify-center gap-0.5 px-1">
                {list.slice(0, 5).map((i) => <span key={i.key} className={i.own ? "h-2 w-3 rounded-sm" : "size-2 rounded-full"} style={i.external || i.tentative ? { boxShadow: `inset 0 0 0 2px ${i.color}` } : { background: i.color }} />)}
              </span>
            </Link>
          );
        return (
          <div key={ds} className={`min-h-28 min-w-0 space-y-0.5 p-1 ${out ? "bg-neutral-950/70 opacity-60" : "bg-neutral-950"} ${selected === ds ? "ring-2 ring-inset ring-amber-500" : ""}`}>
            <Link href={dayHref(ds)} scroll={false} title="Tag anzeigen">{num}</Link>
            {list.slice(0, 4).map((i) => (
              <Wrap key={i.key} href={hrefOf(i, base)} style={look(i)} title={[i.title, when(i), i.sub, i.place].filter(Boolean).join("\n")} className="block truncate rounded px-1.5 py-0.5 text-[11px] leading-tight">
                {i.own && !i.tentative && "★ "}{i.startTime && +i.date === +d && <span className="opacity-70">{i.startTime} </span>}{i.title}
              </Wrap>
            ))}
            {list.length > 4 && <Link href={dayHref(ds)} scroll={false} className="block px-1.5 text-[11px] text-neutral-400 hover:text-white">+ {list.length - 4} weitere</Link>}
          </div>
        );
      })}
    </div>
  );
}

/** Terminliste, nach Monaten gegliedert. */
export function CalendarList({ items, base, months = true, className = "" }: { items: CalItem[]; base: CalBase; months?: boolean; className?: string }) {
  let prev = "";
  return (
    <div className={`space-y-2 ${className}`}>
      {items.map((i) => {
        const m = monthLabel(i.date);
        const head = months && m !== prev;
        prev = m;
        return (
          <div key={i.key} className="space-y-2">
            {head && <div className="pt-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">{m}</div>}
            <Wrap href={hrefOf(i, base)} className={`flex items-center gap-3 rounded-xl border p-3 ${i.own && !i.tentative ? "border-emerald-500 bg-emerald-500/15" : i.own ? "border-amber-500/60 bg-amber-500/10" : "border-neutral-800 bg-neutral-900/60"}`}>
              <span className="self-stretch rounded" style={i.external ? { width: 6, background: `repeating-linear-gradient(135deg, ${i.color} 0 4px, transparent 4px 8px)` } : { width: 6, background: i.color }} />
              <div className="w-10 shrink-0 text-center">
                <div className="text-xl font-bold leading-none">{i.date.getUTCDate()}</div>
                <div className="text-xs text-neutral-500">{i.date.toLocaleDateString("de-DE", { weekday: "short", timeZone: "UTC" })}</div>
              </div>
              <div className="min-w-0">
                <div className="font-semibold">{i.own && !i.tentative && <span className="text-emerald-300" title="Eigener Einsatz">★ </span>}{i.title}</div>
                <div className="text-sm text-neutral-400">{[when(i), i.sub, i.place].filter(Boolean).join(" · ")}</div>
                {i.times?.map((t) => <div key={t.id} className="text-xs text-amber-300">{t.time} {t.label}</div>)}
              </div>
            </Wrap>
          </div>
        );
      })}
    </div>
  );
}
