"use client";

import Link from "next/link";
import { useState } from "react";
import { hasPages } from "@/lib/pdf";
import { openPdf } from "@/lib/pdfTab";

/** Leiste über Druckdokumenten: deutlicher Weg zurück und Drucken. Wird beim Drucken ausgeblendet. */
export function PrintButton({ label = "Drucken", back, backLabel = "Zurück" }: { label?: string; back?: string; backLabel?: string }) {
  const [busy, setBusy] = useState(false);
  // Dokumente aus dem Baukasten druckt das PDF: Nur dort stimmen Briefpapier, Ränder und Fußzeile auf jeder Seite
  async function print() {
    if (!hasPages()) return window.print();
    setBusy(true);
    try { await openPdf(`${document.title}.pdf`, true); } catch { window.print(); }
    setBusy(false);
  }
  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      {back && (
        <Link href={back} className="rounded bg-neutral-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-neutral-700">← {backLabel}</Link>
      )}
      <button onClick={() => void print()} disabled={busy} className="rounded border border-neutral-400 px-3 py-1.5 text-sm">{busy ? "Einen Moment …" : label}</button>
    </div>
  );
}
