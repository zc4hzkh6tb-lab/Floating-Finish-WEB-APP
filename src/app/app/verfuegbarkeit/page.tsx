import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { crewBusy } from "@/lib/crew";
import { toggleUnavailable } from "../team-actions";

export const dynamic = "force-dynamic";

/** Kalender zum Sperren eigener Tage. Gebuchte Tage sind markiert. */
export default async function AvailabilityPage({ searchParams }: { searchParams: Promise<{ monat?: string }> }) {
  const u = await requireUser();
  const sp = await searchParams;
  const month = sp.monat && /^\d{4}-\d{2}$/.test(sp.monat) ? sp.monat : new Date().toISOString().slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const busy = await crewBusy(first, new Date(Date.UTC(y, m - 1, days)));
  const offset = (first.getUTCDay() + 6) % 7; // Montag zuerst
  const shift = (k: number) => new Date(Date.UTC(y, m - 1 + k, 1)).toISOString().slice(0, 7);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="mx-4 mt-4 space-y-3">
      <h1 className="text-xl font-bold">Meine Verfügbarkeit</h1>
      <p className="text-sm text-neutral-400">Tippe auf einen Tag, an dem du nicht kannst. Das Büro sieht das bei der Planung. Nochmal tippen gibt den Tag wieder frei.</p>
      <div className="flex items-center justify-between">
        <Link href={`?monat=${shift(-1)}`} className="btn-ghost !py-1">←</Link>
        <span className="font-semibold">{first.toLocaleDateString("de-DE", { month: "long", year: "numeric", timeZone: "UTC" })}</span>
        <Link href={`?monat=${shift(1)}`} className="btn-ghost !py-1">→</Link>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs">
        {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((d) => <div key={d} className="text-neutral-500">{d}</div>)}
        {Array.from({ length: offset }, (_, i) => <div key={`x${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const ds = `${month}-${String(i + 1).padStart(2, "0")}`;
          const c = busy.get(u.id, ds);
          const job = c?.jobs[0];
          const past = ds < today;
          return (
            <form key={ds} action={toggleUnavailable}>
              <input type="hidden" name="date" value={ds} />
              <button
                disabled={past || !!job}
                className={`flex h-12 w-full flex-col items-center justify-center rounded-lg border text-sm ${c?.blocked ? "border-red-700 bg-red-700/60" : job ? (job.confirmed ? "border-emerald-700 bg-emerald-700/50" : "border-amber-600 bg-amber-500/40") : "border-neutral-800"} ${past ? "opacity-40" : ""} ${ds === today ? "ring-1 ring-amber-400" : ""}`}
                title={job ? `#${job.number} ${job.name}` : c?.blocked ? "nicht verfügbar" : "verfügbar"}
              >
                {i + 1}
                {job && <span className="text-[9px]">#{job.number}</span>}
                {c?.blocked && !job && <span className="text-[9px]">✕</span>}
              </button>
            </form>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-3 text-xs text-neutral-400">
        <span><span className="inline-block size-3 rounded bg-red-700 align-middle" /> nicht verfügbar</span>
        <span><span className="inline-block size-3 rounded bg-emerald-700 align-middle" /> zugesagt</span>
        <span><span className="inline-block size-3 rounded bg-amber-500 align-middle" /> angefragt</span>
      </div>
    </div>
  );
}
