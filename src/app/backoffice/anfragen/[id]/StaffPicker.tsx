"use client";

import { useState } from "react";

export type StaffOption = { id: string; name: string; positions: string; core: boolean; asked: boolean; conflicts: string[] };

/** Auswahl beim Anfragen: zuerst das Stammpersonal des Teams, alle anderen über die Suche. */
export function StaffPicker({ people, team }: { people: StaffOption[]; team: string | null }) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const core = people.filter((p) => p.core);
  const rest = people.filter((p) => !p.core);
  const term = q.trim().toLowerCase();
  const showAll = all || core.length === 0;
  // Ausgewählte bleiben sichtbar, auch wenn die Suche sie nicht trifft
  const found = rest.filter((p) => picked.has(p.id) || (term ? `${p.name} ${p.positions}`.toLowerCase().includes(term) : showAll));
  const set = (id: string, on: boolean) => setPicked((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
  const ready = core.filter((p) => !p.asked && !p.conflicts.length);
  const row = (p: StaffOption) => (
    <label key={p.id} className="flex items-center gap-2 rounded px-1 py-1 text-sm hover:bg-neutral-800/60">
      <input type="checkbox" checked={picked.has(p.id)} onChange={(e) => set(p.id, e.target.checked)} className="size-4 shrink-0 accent-amber-500" />
      <span className="min-w-0 flex-1">{p.name}{p.positions && <span className="text-xs text-neutral-500"> · {p.positions}</span>}</span>
      {p.asked && <span className="text-xs text-sky-300">schon angefragt</span>}
      {p.conflicts.length > 0 && <span className="text-xs text-red-400" title={p.conflicts.join("\n")}>⚠ {p.conflicts[0]}{p.conflicts.length > 1 ? " …" : ""}</span>}
    </label>
  );
  return (
    <div className="space-y-2">
      {[...picked].map((id) => <input key={id} type="hidden" name="userIds" value={id} />)}
      {core.length > 0 ? (
        <div className="rounded-lg border border-sky-900 p-2">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-sky-200">Stammpersonal von {team}</span>
            {ready.length > 0 && <button type="button" onClick={() => setPicked((s) => new Set([...s, ...ready.map((p) => p.id)]))} className="text-xs text-amber-400 hover:underline">alle Freien auswählen ({ready.length})</button>}
          </div>
          {core.map(row)}
        </div>
      ) : (
        <p className="text-xs text-neutral-400">{team ? `${team} hat noch kein Stammpersonal. Du legst es unter Einstellungen → Kamerateams fest.` : "Mit einem Team wird hier dessen Stammpersonal vorgeschlagen."}</p>
      )}
      <div>
        <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} placeholder={core.length ? "Andere Person suchen (Name oder Position)" : "Person suchen (Name oder Position)"} aria-label="Person suchen" className="input" />
        {found.length > 0 && <div className="mt-1 max-h-60 overflow-y-auto">{found.map(row)}</div>}
        {term && found.length === 0 && <p className="mt-1 text-xs text-neutral-500">Niemand gefunden.</p>}
        {core.length > 0 && !term && rest.length > 0 && <button type="button" onClick={() => setAll((v) => !v)} className="mt-1 text-xs text-neutral-400 underline">{all ? "weitere ausblenden" : `alle weiteren zeigen (${rest.length})`}</button>}
      </div>
    </div>
  );
}
