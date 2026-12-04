import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { canSeeBooking } from "@/lib/access";
import { prisma } from "@/lib/db";
import { RUNDOWN_KINDS } from "@/lib/show";
import { toggleRundownDone } from "@/app/team-show-actions";

export const dynamic = "force-dynamic";

export default async function RundownTeam({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  if (!(await canSeeBooking(u, id))) notFound();
  const b = await prisma.bookingRequest.findUnique({ where: { id }, select: { id: true, eventName: true, rundown: { orderBy: [{ date: "asc" }, { sortOrder: "asc" }] } } });
  if (!b) notFound();
  let lastDay = "";
  return (
    <div className="mx-4 mt-4 space-y-2">
      <Link href={`/app/projekt/${b.id}`} className="text-sm text-amber-400">← {b.eventName}</Link>
      <h1 className="text-xl font-bold">Sendeablauf</h1>
      {b.rundown.length === 0 && <p className="text-neutral-500">Noch kein Ablauf hinterlegt.</p>}
      {b.rundown.map((r) => {
        const day = r.date ? r.date.toLocaleDateString("de-DE", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: "UTC" }) : "";
        const head = day && day !== lastDay ? ((lastDay = day), <h2 key={`h${r.id}`} className="pt-2 text-sm font-semibold text-neutral-400">{day}</h2>) : null;
        return (
          <div key={r.id}>
            {head}
            <form action={toggleRundownDone}>
              <input type="hidden" name="itemId" value={r.id} />
              <button className={`flex w-full items-center gap-3 rounded-xl border border-neutral-800 p-3 text-left ${r.done ? "opacity-40" : ""}`} style={{ borderLeft: `6px solid ${RUNDOWN_KINDS[r.kind]?.color ?? "#555"}` }}>
                <span className="w-12 shrink-0 font-mono text-lg">{r.time ?? ""}</span>
                <span className="flex-1">
                  <span className={`font-semibold ${r.done ? "line-through" : ""}`}>{r.title}</span>
                  <span className="block text-xs text-neutral-400">{RUNDOWN_KINDS[r.kind]?.label}{r.durationMin ? ` · ${r.durationMin} min` : ""}{r.note ? ` · ${r.note}` : ""}</span>
                </span>
                <span className="text-xl">{r.done ? "✓" : "○"}</span>
              </button>
            </form>
          </div>
        );
      })}
    </div>
  );
}
