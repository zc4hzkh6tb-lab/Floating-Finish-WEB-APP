"use client";

import Link from "next/link";

/** Leiste über Druckdokumenten: deutlicher Weg zurück und Drucken. Wird beim Drucken ausgeblendet. */
export function PrintButton({ label = "Drucken / PDF", back, backLabel = "Zurück" }: { label?: string; back?: string; backLabel?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      {back && (
        <Link href={back} className="rounded bg-neutral-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-neutral-700">← {backLabel}</Link>
      )}
      <button onClick={() => window.print()} className="rounded border border-neutral-400 px-3 py-1.5 text-sm">{label}</button>
    </div>
  );
}
