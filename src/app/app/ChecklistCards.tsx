import { checklistCount } from "@/lib/checklists";
import { ChecklistItems } from "./ChecklistItems";

type List = { id: string; name: string; userId: string | null; items: { id: string; text: string; done: boolean; doneBy: string | null }[] };

/** Checklisten eines Jobs: erst die eigene, dann die fürs ganze Team. Persönliche Listen anderer bleiben weg. */
export function ChecklistCards({ lists, userId }: { lists: List[]; userId: string }) {
  const shown = [...lists.filter((c) => c.userId === userId), ...lists.filter((c) => !c.userId)];
  if (!shown.length) return <p className="px-4 text-sm text-neutral-500">Für diesen Job gibt es noch keine Checkliste.</p>;
  return (
    <div className="mx-4 space-y-2">
      {shown.map((c) => {
        const { done, total } = checklistCount([c]);
        const ready = total > 0 && done === total;
        return (
          <details key={c.id} className={`ff-fold rounded-2xl border bg-neutral-900/60 ${ready ? "border-emerald-800" : "border-neutral-800"}`}>
            <summary className="flex cursor-pointer items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{c.name}</span>
                <span className="text-xs text-neutral-400">{c.userId ? "Nur für dich" : "Fürs ganze Team"}</span>
              </span>
              <span className={`shrink-0 text-sm tabular-nums ${ready ? "text-emerald-300" : "text-amber-300"}`}>{ready ? "✓ fertig" : `${done} von ${total}`}</span>
              <span aria-hidden className="ff-arrow text-neutral-500 transition-transform">›</span>
            </summary>
            <ChecklistItems items={c.items} />
          </details>
        );
      })}
    </div>
  );
}
