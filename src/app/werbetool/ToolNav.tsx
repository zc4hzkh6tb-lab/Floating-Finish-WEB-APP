"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [["/werbetool", "Anfragen"], ["/werbetool/flaechen", "Werbeflächen"], ["/werbetool/termine", "Termine"], ["/werbetool/einstellungen", "Einstellungen"]];

export function ToolNav({ fresh }: { fresh: number }) {
  const path = usePathname();
  const current = TABS.slice(1).find(([h]) => path.startsWith(h))?.[0] ?? "/werbetool";
  return (
    <nav aria-label="Werbungstool" className="ff-tabs mx-auto flex max-w-5xl gap-1 overflow-x-auto px-2 text-sm">
      {TABS.map(([href, label]) => (
        <Link key={href} href={href} aria-current={href === current ? "page" : undefined} className={`flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 ${href === current ? "border-amber-500 font-semibold text-amber-300" : "border-transparent text-neutral-300 hover:text-white"}`}>
          {label}{href === "/werbetool" && fresh > 0 && <span title="neue Anfragen" className="rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-black">{fresh}</span>}
        </Link>
      ))}
    </nav>
  );
}
