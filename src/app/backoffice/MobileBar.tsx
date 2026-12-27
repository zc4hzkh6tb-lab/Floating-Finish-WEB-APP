"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { locate, mayOpen, type Favorite } from "@/lib/nav";
import { Count, Sidebar, sumBadges, type MenuProps } from "./Sidebar";
import { useFavorites } from "./Favorites";

const SLOTS = 3;
const DEFAULTS: Favorite[] = [
  { href: "/backoffice", label: "Jobs" },
  { href: "/backoffice/kalender", label: "Kalender" },
  { href: "/backoffice/inventar", label: "Inventar" },
  { href: "/backoffice/aufgaben", label: "Wiedervorlagen" },
];

/** Untere Leiste am Handy: die ersten Seiten aus dem Schnellzugriff (sonst Jobs, Kalender, Inventar) und das ganze Menü. */
function Bar({ who, ...menu }: MenuProps & { who: string }) {
  const [open, setOpen] = useState(false);
  const { list } = useFavorites();
  const path = usePathname();
  const search = useSearchParams();
  const here = locate(path, search);
  const current = here.exact && here.tab ? here.tab.href : path;
  const at = `${path}?${search}`;
  useEffect(() => setOpen(false), [at]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.documentElement.classList.add("ff-menu-open");
    window.addEventListener("keydown", esc);
    return () => {
      document.documentElement.classList.remove("ff-menu-open");
      window.removeEventListener("keydown", esc);
    };
  }, [open]);

  const slots = [...list, ...DEFAULTS.filter((d) => !list.some((f) => f.href === d.href))].filter((f) => mayOpen(f.href, menu.perms, menu.admin)).slice(0, SLOTS);
  const total = sumBadges(Object.values(menu.badges));
  const cell = (on: boolean) => `relative flex h-14 min-w-0 items-center justify-center px-1 text-center text-xs ${on ? "font-semibold text-amber-400" : "text-neutral-300"}`;
  return (
    <div className="print:hidden lg:hidden">
      <div id="ff-menu" hidden={!open} className="fixed inset-x-0 top-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-40 overflow-y-auto overscroll-contain bg-neutral-950 px-3 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-6">
        <div className="mb-3 flex items-center justify-between px-1">
          <div><div className="font-semibold">Backoffice</div><div className="text-xs text-neutral-500">{who}</div></div>
          <button type="button" onClick={() => setOpen(false)} aria-label="Menü schließen" className="size-11 rounded-lg text-xl text-neutral-400">✕</button>
        </div>
        {/* Tipp auf die aktuelle Seite ändert die Adresse nicht, soll das Menü aber auch schließen */}
        <div onClick={(e) => (e.target as Element).closest("a") && setOpen(false)}><Sidebar {...menu} /></div>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 border-t border-neutral-800 px-3 pt-2 text-sm text-neutral-400">
          <Link href="/app" prefetch={false} className="py-2.5">Team-App</Link>
          <Link href="/buchen" className="py-2.5">Buchungsseite</Link>
          <form action="/logout" method="post" className="ml-auto"><button className="py-2.5">Abmelden</button></form>
        </div>
      </div>
      <nav aria-label="Schnellleiste" className="fixed inset-x-0 bottom-0 z-40 grid border-t border-neutral-800 bg-neutral-950/95 backdrop-blur" style={{ gridTemplateColumns: `repeat(${slots.length + 1}, minmax(0, 1fr))`, paddingBottom: "env(safe-area-inset-bottom)" }}>
        {slots.map((f) => (
          <Link key={f.href} href={f.href} onClick={() => setOpen(false)} aria-current={!open && f.href === current ? "page" : undefined} className={cell(!open && f.href === current)}>
            <span className="line-clamp-2 break-words">{f.label}</span>
            {menu.badges[f.href] && <span className="absolute top-1 right-1"><Count b={menu.badges[f.href]} /></span>}
          </Link>
        ))}
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="ff-menu" className={cell(open)}>
          <span><span aria-hidden className="mr-1">☰</span>Menü</span>
          {total && <span className="absolute top-1 right-1"><Count b={total} /></span>}
        </button>
      </nav>
    </div>
  );
}

export function MobileBar(props: MenuProps & { who: string }) {
  return <Suspense fallback={null}><Bar {...props} /></Suspense>;
}
