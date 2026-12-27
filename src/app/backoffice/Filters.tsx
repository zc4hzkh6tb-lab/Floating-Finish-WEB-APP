"use client";

import { useState } from "react";

/** Filterleiste (GET-Formular): Am Handy steht nur die Suche da, die übrigen Filter klappen auf. active = Anzahl gesetzter Filter. */
export function Filters({ search, active = 0, submit = "Filtern", className = "flex flex-wrap items-end gap-3", children }: { search: React.ReactNode; active?: number; submit?: string; className?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <form className={className}>
      <div className="flex w-full items-end gap-2 lg:contents">
        {search}
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={`btn-ghost shrink-0 lg:hidden ${active ? "!border-amber-500 text-amber-300" : ""}`}>Filter{active ? ` (${active})` : ""}</button>
        <button className={`btn-ghost shrink-0 lg:hidden ${open ? "hidden" : ""}`} aria-label="Suchen">🔍</button>
      </div>
      <div className={`${open ? "grid" : "hidden"} w-full grid-cols-2 items-end gap-3 lg:contents [&_.input]:max-lg:!w-full`}>
        {children}
        <button className="btn-ghost max-lg:col-span-2">{submit}</button>
      </div>
    </form>
  );
}
