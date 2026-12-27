"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { saveHolding } from "../../gear-actions";

type Named = { id: string; name: string };
export type HoldingRow = { articleId: string; article: string; number: string | null; userId: string; user: string; quantity: number; positionIds: string[] };
type Props = {
  rows: HoldingRow[];
  /** Fester Artikel (Artikelseite) oder feste Person (Personalakte). */
  articleId?: string;
  userId?: string;
  articles?: { id: string; number: string | null; name: string }[];
  people?: Named[];
  positions: Named[]; // Positionen mit eigenem Material
  sites: Named[];
  readOnly?: boolean;
  hideEmpty?: boolean;
};

/** Welches Material liegt bei wem, und bei welchen Positionen kommt es mit. */
export function Holdings({ rows, articleId, userId, articles = [], people = [], positions, sites, readOnly, hideEmpty }: Props) {
  const label = (a: { number: string | null; name: string }) => (a.number ? `${a.number} · ${a.name}` : a.name);
  const [article, setArticle] = useState("");
  const [person, setPerson] = useState("");
  const [qty, setQty] = useState("1");
  const [from, setFrom] = useState("");
  const [role, setRole] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const save = (h: { articleId: string; userId: string; quantity: number; positionIds: string[]; fromSiteId?: string | null }, done?: () => void) =>
    start(async () => {
      const r = await saveHolding(h);
      setError(r?.error ?? null);
      if (r?.error) return;
      done?.();
      router.refresh();
    });
  const add = () => {
    const a = articleId ?? articles.find((x) => label(x) === article.trim() || x.name === article.trim())?.id;
    const u = userId ?? person;
    if (!a) return setError("Bitte einen Artikel aus der Liste wählen.");
    if (!u) return setError("Bitte eine Person wählen.");
    const old = rows.find((r) => r.articleId === a && r.userId === u);
    save({ articleId: a, userId: u, quantity: (old?.quantity ?? 0) + (Math.trunc(Number(qty)) || 0), positionIds: old ? (role && old.positionIds.length ? [...new Set([...old.positionIds, role])] : old.positionIds) : role ? [role] : [], fromSiteId: from || null }, () => { setArticle(""); setPerson(""); setQty("1"); });
  };
  return (
    <div className={pending ? "opacity-60" : ""}>
      {rows.length === 0 ? !hideEmpty && <p className="text-sm text-neutral-500">{articleId ? "Liegt bei keiner Person." : "Kein Material zugeordnet."}</p> : (
        <ul className="divide-y divide-neutral-800">
          {rows.map((r) => (
            <li key={r.articleId + r.userId} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2 text-sm">
              <div className="min-w-48 flex-1">
                {!articleId && <Link href={`/backoffice/inventar/${r.articleId}`} className="hover:text-amber-300"><span className="font-mono text-xs text-neutral-500">{r.number}</span> {r.article}</Link>}
                {!userId && <div className={articleId ? "" : "text-xs text-neutral-400"}>{articleId ? <Link href={`/backoffice/personal/${r.userId}`} className="hover:text-amber-300">{r.user}</Link> : r.user}</div>}
              </div>
              {positions.length > 0 && (
                <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-300">
                  <legend className="sr-only">Kommt mit bei</legend>
                  <span className="text-neutral-500">{r.positionIds.length ? "Kommt mit als" : "Kommt bei jeder Rolle mit, oder nur als"}</span>
                  {positions.map((p) => (
                    <label key={p.id} className="flex items-center gap-1.5 py-1">
                      <input type="checkbox" disabled={readOnly || pending} checked={r.positionIds.includes(p.id)} onChange={(e) => save({ ...r, positionIds: e.target.checked ? [...r.positionIds, p.id] : r.positionIds.filter((x) => x !== p.id) })} className="size-4 accent-amber-500" />{p.name}
                    </label>
                  ))}
                </fieldset>
              )}
              <label className="flex items-center gap-1.5 text-xs text-neutral-400">Menge
                <input key={r.quantity} type="number" min={1} defaultValue={r.quantity} disabled={readOnly || pending} onBlur={(e) => { const n = Math.trunc(Number(e.target.value)); if (n > 0 && n !== r.quantity) save({ ...r, quantity: n }); else e.target.value = String(r.quantity); }} className="input !w-16 !py-1 text-right" />
              </label>
              {!readOnly && <button type="button" disabled={pending} onClick={() => save({ ...r, quantity: 0 })} className="py-1 text-xs text-red-400">zurückgegeben</button>}
            </li>
          ))}
        </ul>
      )}
      {!readOnly && (
        <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-neutral-800 pt-3">
          {!articleId && (
            <label className="min-w-56 flex-1 text-xs text-neutral-400">Artikel oder Set
              <input value={article} onChange={(e) => setArticle(e.target.value)} list="ff-holding-articles" placeholder="Nummer oder Name tippen …" className="input mt-1" />
              <datalist id="ff-holding-articles">{articles.map((a) => <option key={a.id} value={label(a)} />)}</datalist>
            </label>
          )}
          {!userId && (
            <label className="min-w-44 flex-1 text-xs text-neutral-400">Liegt bei
              <select value={person} onChange={(e) => setPerson(e.target.value)} className="input mt-1"><option value="">wählen …</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            </label>
          )}
          {positions.length > 0 && (
            <label className="text-xs text-neutral-400">Kommt mit als
              <select value={role} onChange={(e) => setRole(e.target.value)} className="input mt-1"><option value="">jede dieser Rollen</option>{positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            </label>
          )}
          <label className="text-xs text-neutral-400">Menge<input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} className="input mt-1 !w-20" /></label>
          {sites.length > 0 && (
            <label className="text-xs text-neutral-400">Kommt aus
              <select value={from} onChange={(e) => setFrom(e.target.value)} className="input mt-1"><option value="">nicht verteiltem Bestand</option>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
            </label>
          )}
          <button type="button" disabled={pending} onClick={add} className="btn-primary !px-4 !py-2 text-sm">Zuordnen</button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 rounded-lg border border-red-800 bg-red-950/40 px-3 py-2 text-sm text-red-200">{error}</p>}
    </div>
  );
}
