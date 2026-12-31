"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Kundenseiten und Werbungstool bringen ihren eigenen Kopf mit (SiteShell)
const SITE = /^\/($|buchen|portal|angebot|vorschau|werbung|werbetool)/;

export function AppHeader() {
  if (SITE.test(usePathname())) return null;
  return (
    <header className="border-b border-neutral-800 print:hidden">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
        <Link href="/" className="font-bold tracking-tight">Floating<span className="text-amber-400">Finish</span></Link>
        <nav className="flex gap-4 text-sm text-neutral-400">
          <Link href="/buchen" className="hover:text-white">Buchen</Link>
          <Link href="/app" prefetch={false} className="hover:text-white">Team-App</Link>
          <Link href="/backoffice" prefetch={false} className="hover:text-white">Backoffice</Link>
        </nav>
      </div>
    </header>
  );
}
