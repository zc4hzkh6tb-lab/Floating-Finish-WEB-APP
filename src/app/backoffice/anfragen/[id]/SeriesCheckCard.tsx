import type { CheckItem } from "@/lib/seriesCheck";
import { toggleSeriesCheck } from "../../funding-actions";
import { Card } from "./ui";

/** Vorgaben je Serie: Zahlen prüft das System, der Rest wird abgehakt. */
export function SeriesCheckCard({ bookingId, items }: { bookingId: string; items: CheckItem[] }) {
  if (!items.length) return null;
  const toggle = (i: CheckItem, label: string, className: string) => (
    <form action={toggleSeriesCheck} className="shrink-0">
      <input type="hidden" name="bookingId" value={bookingId} /><input type="hidden" name="key" value={i.key} /><input type="hidden" name="done" value={i.done ? "0" : "1"} />
      <button className={className} aria-label={`${label}: ${i.series}, ${i.text}`}>{label}</button>
    </form>
  );
  return (
    <div className="lg:col-span-2">
      <Card title="Vorgaben der Serien">
        <div className="grid gap-4">
          {[...new Set(items.map((i) => i.series))].map((name) => (
            <div key={name}>
              <h3 className="mb-1 font-semibold">{name}</h3>
              <ul>
                {items.filter((i) => i.series === name).map((i) => (
                  <li key={i.key} className="flex items-center gap-3 border-t border-neutral-800 py-2">
                    <span aria-hidden className={`w-4 shrink-0 text-center font-bold ${i.met || i.done ? "text-emerald-400" : i.kind === "ZAHL" ? "text-red-400" : "text-neutral-500"}`}>{i.met || i.done ? "✓" : i.kind === "ZAHL" ? "!" : "○"}</span>
                    <span className={`min-w-0 flex-1 ${!i.met && !i.done && i.kind === "ZAHL" ? "text-red-200" : ""}`}>{i.text}{i.kind === "ZAHL" && i.done && !i.met && <span className="text-neutral-400"> (Ausnahme genehmigt)</span>}</span>
                    {i.kind === "PUNKT" && toggle(i, i.done ? "Zurücknehmen" : "Abhaken", "btn-ghost !py-1 text-sm")}
                    {i.kind === "ZAHL" && !i.met && toggle(i, i.done ? "Zurücknehmen" : "Als Ausnahme genehmigen", "btn-ghost !py-1 text-sm")}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
