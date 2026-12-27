"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { saveDistribution } from "../../site-actions";

export type DistRow = { id: string; number: string | null; name: string; categoryId: string | null; total: number; fixed: boolean; at: Record<string, number> };
type Props = { rows: DistRow[]; sites: { id: string; name: string }[]; cats?: { id: string; path: string; ids: string[] }[]; readOnly?: boolean };

/** Bestand je Artikel auf Standorte verteilen. Gespeichert werden nur geänderte Felder. */
export function Distribution({ rows, sites, cats, readOnly }: Props) {
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(sites[0]?.id ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  const key = (a: string, s: string) => `${a}|${s}`;
  const value = (r: DistRow, s: string) => edits[key(r.id, s)] ?? String(r.at[s] ?? 0);
  const amount = (r: DistRow, s: string) => Math.max(0, Math.trunc(Number(value(r, s))) || 0);
  const rest = (r: DistRow) => r.total - sites.reduce((n, s) => n + amount(r, s.id), 0);
  const inCat = cat ? new Set(cats?.find((c) => c.id === cat)?.ids ?? [cat]) : null;
  const shown = rows.filter((r) => (!inCat || (r.categoryId && inCat.has(r.categoryId))) && (!q.trim() || `${r.number ?? ""} ${r.name}`.toLowerCase().includes(q.trim().toLowerCase())) && (!open || rest(r) !== 0));
  const changed = rows.flatMap((r) => sites.filter((s) => edits[key(r.id, s.id)] !== undefined && amount(r, s.id) !== (r.at[s.id] ?? 0)).map((s) => ({ articleId: r.id, siteId: s.id, quantity: amount(r, s.id) })));
  const over = rows.filter((r) => rest(r) < 0);

  const set = (a: string, s: string, v: string) => { setMsg(null); setEdits((e) => ({ ...e, [key(a, s)]: v })); };
  const fill = () => {
    setMsg(null);
    setEdits((e) => {
      const next = { ...e };
      for (const r of shown) if (rest(r) > 0) next[key(r.id, target)] = String(amount(r, target) + rest(r));
      return next;
    });
  };
  const save = () => start(async () => {
    const res = await saveDistribution(changed);
    if (res?.error) return setMsg({ ok: false, text: res.error });
    setEdits({});
    setMsg({ ok: true, text: "Gespeichert" });
    router.refresh();
  });

  return (
    <div className="space-y-3">
      {cats && (
        <div className="flex flex-wrap items-center gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Artikel suchen" aria-label="Artikel suchen" className="input !w-52" />
          <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Kategorie" className="input !w-auto"><option value="">alle Kategorien</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.path}</option>)}</select>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} className="size-4 accent-amber-500" />nur noch nicht verteilte</label>
          {!readOnly && (
            <span className="ml-auto flex items-center gap-2 text-sm">
              <span className="text-neutral-400">Rest der angezeigten Artikel an</span>
              <select value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Ziel-Lagerort" className="input !w-auto">{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
              <button type="button" onClick={fill} className="btn-ghost !py-1.5">eintragen</button>
            </span>
          )}
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead className="bg-neutral-900 text-left text-xs text-neutral-400">
            <tr>
              <th className="p-2">Artikel</th>
              <th className="p-2 text-right" title="Ohne Teile, die fest in Einheiten stecken">Bestand</th>
              {sites.map((s) => <th key={s.id} className="p-2 text-right">{s.name}</th>)}
              <th className="p-2 text-right">nicht verteilt</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const left = rest(r);
              return (
                <tr key={r.id} className="border-t border-neutral-800">
                  <td className="p-2"><Link href={`/backoffice/inventar/${r.id}`} className="hover:text-amber-300"><span className="font-mono text-xs text-neutral-500">{r.number}</span> {r.name}</Link>{r.fixed && <span className="ml-2 rounded bg-sky-900/60 px-1.5 text-[10px] text-sky-200">Feste Einheit</span>}</td>
                  <td className="p-2 text-right tabular-nums">{r.total}</td>
                  {sites.map((s) => (
                    <td key={s.id} className="p-1 text-right">
                      <input type="number" min={0} disabled={readOnly} value={value(r, s.id)} onChange={(e) => set(r.id, s.id, e.target.value)} onFocus={(e) => e.target.select()} aria-label={`${r.name}, ${s.name}`} className={`input !w-20 !py-1 text-right ${amount(r, s.id) !== (r.at[s.id] ?? 0) ? "!border-amber-500" : ""}`} />
                    </td>
                  ))}
                  <td className={`p-2 text-right tabular-nums ${left < 0 ? "font-semibold text-red-300" : left > 0 ? "text-amber-300" : "text-neutral-500"}`}>{left < 0 ? `${-left} zu viel` : left}</td>
                </tr>
              );
            })}
            {shown.length === 0 && <tr><td colSpan={sites.length + 3} className="p-4 text-center text-neutral-500">Keine Artikel in dieser Auswahl.</td></tr>}
          </tbody>
        </table>
      </div>
      {!readOnly && (
        <div className="sticky bottom-0 flex flex-wrap items-center gap-3 bg-neutral-950/95 py-2">
          <button type="button" onClick={save} disabled={pending || !changed.length} className="btn-primary !px-4 !py-2 text-sm disabled:opacity-40">{pending ? "speichert …" : "Verteilung speichern"}</button>
          {changed.length > 0 && <><span className="text-sm text-neutral-400">{changed.length} geändert</span><button type="button" onClick={() => setEdits({})} className="text-sm text-neutral-400 hover:text-white">verwerfen</button></>}
          {over.length > 0 && <span className="text-sm text-red-300">Zu viel verteilt: {over.slice(0, 3).map((r) => r.name).join(", ")}{over.length > 3 ? " …" : ""}</span>}
          {msg && <span role="status" className={`text-sm ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>{msg.text}</span>}
        </div>
      )}
    </div>
  );
}
