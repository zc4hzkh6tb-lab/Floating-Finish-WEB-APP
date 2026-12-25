"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [["", "Einzelgeräte"], ["/sets", "Sets & Anlagen"], ["/personal", "Personal & Fahrt"], ["/pakete", "Pakete"], ["/vorgaben", "Vorgaben"]] as const;

export function Tabs() {
  const path = usePathname().replace("/backoffice/kalkulation", "");
  const active = TABS.find(([p]) => p && path.startsWith(p))?.[0] ?? "";
  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 print:hidden">
      <div role="navigation" aria-label="Kostenrechner" className="flex gap-1 overflow-x-auto border-b border-neutral-800">
        {TABS.map(([p, l]) => (
          <Link key={p} href={`/backoffice/kalkulation${p}`} aria-current={p === active ? "page" : undefined} className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm ${p === active ? "border-amber-500 font-semibold text-amber-300" : "border-transparent text-neutral-400 hover:text-white"}`}>{l}</Link>
        ))}
      </div>
    </div>
  );
}
