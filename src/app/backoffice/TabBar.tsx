"use client";

import { useEffect, useRef } from "react";

/** Reiterleiste, die am Handy quer scrollt und den aktiven Reiter ins Bild holt. */
export function TabBar({ label, active, sticky, className = "", children }: { label: string; active?: string; sticky?: boolean; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    const on = el?.querySelector<HTMLElement>("[aria-current]");
    if (el && on) el.scrollLeft = on.offsetLeft - el.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
  }, [active]);
  return (
    <nav ref={ref} aria-label={label} className={`ff-tabs flex gap-1 overflow-x-auto border-b border-neutral-800 ${sticky ? "sticky top-0 z-10 bg-neutral-950/95 backdrop-blur" : ""} ${className}`}>
      {children}
    </nav>
  );
}
