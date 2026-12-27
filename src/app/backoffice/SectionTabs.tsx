"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { locate, type NavGroup } from "@/lib/nav";
import { TabBar } from "./TabBar";

/** Reiter für Seiten, die sich einen Menüpunkt teilen. Auf Detailseiten bleiben sie weg. */
export function SectionTabs({ nav }: { nav: NavGroup[] }) {
  const { item, tab, exact } = locate(usePathname(), useSearchParams());
  const tabs = nav.flatMap((g) => g.items).find((i) => i.label === item?.label)?.tabs ?? [];
  if (!item || item.ownTabs || !exact || tabs.length < 2) return null;
  return (
    <div className="mx-auto max-w-6xl px-4 pt-4 lg:pt-6 print:hidden">
      <TabBar label={item.label} active={tab?.href}>
        {tabs.map((t) => (
          <Link key={t.href} href={t.href} aria-current={t.href === tab?.href ? "page" : undefined} className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm ${t.href === tab?.href ? "border-amber-500 font-semibold text-white" : "border-transparent text-neutral-400 hover:text-white"}`}>
            {t.label}
          </Link>
        ))}
      </TabBar>
    </div>
  );
}
