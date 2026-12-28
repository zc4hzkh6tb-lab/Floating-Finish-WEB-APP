"use client";

import { useState } from "react";

/** Geräte zu einem Abo suchen und sammeln. */
export function ArticlePicker({ options, selected }: { options: { id: string; label: string }[]; selected: string[] }) {
  const [ids, setIds] = useState(selected);
  const [text, setText] = useState("");
  const name = (id: string) => options.find((o) => o.id === id)?.label ?? "Artikel ohne eigenen Bestand";
  const hits = text.trim() ? options.filter((o) => !ids.includes(o.id) && o.label.toLowerCase().includes(text.trim().toLowerCase())).slice(0, 8) : [];
  const add = (id: string) => { setIds([...ids, id]); setText(""); };
  return (
    <div>
      {ids.map((id) => <input key={id} type="hidden" name="articleIds" value={id} />)}
      <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (hits[0]) add(hits[0].id); } }} placeholder="Gerät suchen …" aria-label="Gerät suchen" autoComplete="off" className="input" />
      {hits.length > 0 && <div className="mt-1 divide-y divide-neutral-800 rounded-lg border border-neutral-700">{hits.map((o) => <button key={o.id} type="button" onClick={() => add(o.id)} className="block w-full px-3 py-2 text-left text-sm hover:bg-neutral-800">{o.label}</button>)}</div>}
      <div className="mt-2 flex flex-wrap gap-2">
        {ids.map((id) => <span key={id} className="flex items-center gap-1 rounded-full bg-neutral-800 px-3 py-1 text-sm">{name(id)}<button type="button" onClick={() => setIds(ids.filter((x) => x !== id))} aria-label={`${name(id)} entfernen`} className="px-1 text-red-400">×</button></span>)}
        {ids.length === 0 && <span className="text-xs text-neutral-500">Ohne Gerät verteilt sich das Abo auf alle Jobs, zum Beispiel Schnittsoftware oder Cloud-Speicher.</span>}
      </div>
    </div>
  );
}
