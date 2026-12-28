"use client";

import { useOptimistic, useTransition } from "react";
import { toggleChecklistItem } from "./team-actions";

type Item = { id: string; text: string; done: boolean; doneBy: string | null };

/** Punkte zum Abhaken. Der Haken erscheint sofort, gespeichert wird im Hintergrund. */
export function ChecklistItems({ items }: { items: Item[] }) {
  const [, start] = useTransition();
  const [cur, set] = useOptimistic(items, (list, x: { id: string; done: boolean }) => list.map((i) => (i.id === x.id ? { ...i, done: x.done, doneBy: null } : i)));
  const toggle = (i: Item) =>
    start(async () => {
      set({ id: i.id, done: !i.done });
      const f = new FormData();
      f.set("itemId", i.id);
      f.set("done", i.done ? "0" : "1");
      await toggleChecklistItem(f);
    });
  return (
    <ul>
      {cur.map((i) => (
        <li key={i.id} className="border-t border-neutral-800">
          <button type="button" role="checkbox" aria-checked={i.done} onClick={() => toggle(i)} className="flex w-full items-start gap-3 px-4 py-3 text-left text-sm">
            <span aria-hidden className={`flex size-6 shrink-0 items-center justify-center rounded border ${i.done ? "border-emerald-500 bg-emerald-500 font-bold text-black" : "border-neutral-500"}`}>{i.done ? "✓" : ""}</span>
            <span className="pt-0.5">
              <span className={i.done ? "text-neutral-500 line-through" : ""}>{i.text}</span>
              {i.done && i.doneBy && <span className="block text-xs text-neutral-500">{i.doneBy}</span>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
