"use client";

import { useEffect, useState } from "react";

/** Leiste am unteren Rand: führt jederzeit zur Bestätigung und verschwindet, sobald das Formular zu sehen ist. */
export function ConfirmBar({ target, price }: { target: string; price: string }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const el = document.getElementById(target);
    if (!el) return;
    const seen = new IntersectionObserver(([e]) => setHidden(e.isIntersecting));
    seen.observe(el);
    return () => seen.disconnect();
  }, [target]);
  if (hidden) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-neutral-300 bg-white text-black print:hidden">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-10">
        <div className="leading-tight"><b>{price}</b><div className="text-xs text-neutral-600">inkl. MwSt.</div></div>
        <a href={`#${target}`} className="rounded-lg px-5 py-3 font-bold" style={{ background: "var(--ff-accent)", color: "var(--ff-on-accent)" }}>Zur Bestätigung</a>
      </div>
    </div>
  );
}
