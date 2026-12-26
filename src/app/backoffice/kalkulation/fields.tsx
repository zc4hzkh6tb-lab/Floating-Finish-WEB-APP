"use client";

import { eur } from "@/lib/labels";

/** Zahlenfeld mit Komma. Leer = der Vorschlag im Platzhalter gilt. */
export function Num({ label, value, onChange, name, hint, placeholder, className = "" }: { label: string; value: string; onChange: (v: string) => void; name?: string; hint?: string; placeholder?: string; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs text-neutral-400">{label}</span>
      <input name={name} value={value} onChange={(e) => onChange(e.target.value)} inputMode="decimal" autoComplete="off" placeholder={placeholder} className="input placeholder:text-neutral-500" />
      {hint && <span className="mt-1 block text-xs text-neutral-500">{hint}</span>}
    </label>
  );
}

export function Row({ label, value, note, strong, tone }: { label: string; value: number | string; note?: React.ReactNode; strong?: boolean; tone?: "good" | "bad" }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-1 ${strong ? "border-t border-neutral-700 font-semibold" : ""}`}>
      <span>{label}{note && <span className="block text-xs font-normal text-neutral-500">{note}</span>}</span>
      <span className={`whitespace-nowrap tabular-nums ${tone === "bad" ? "text-red-400" : tone === "good" ? "text-emerald-400" : ""}`}>{typeof value === "number" ? eur(value) : value}</span>
    </div>
  );
}

export function Stat({ label, value, note, tone }: { label: string; value: string; note?: React.ReactNode; tone?: "good" | "bad" | "main" }) {
  const border = tone === "bad" ? "border-red-800" : tone === "good" ? "border-emerald-800" : tone === "main" ? "border-amber-600" : "border-neutral-800";
  return (
    <div className={`rounded-xl border p-4 ${border}`}>
      <div className="text-xs text-neutral-400">{label}</div>
      <div className="text-2xl font-bold tabular-nums">{value}</div>
      {note && <div className="mt-1 text-xs text-neutral-400">{note}</div>}
    </div>
  );
}

export const Hint = ({ children }: { children: React.ReactNode }) => <p className="rounded-lg border border-amber-800 bg-amber-950/30 px-3 py-2 text-sm text-amber-200">{children}</p>;
export const pctText = (n: number) => `${n.toLocaleString("de-DE", { maximumFractionDigits: 1 })} %`;
