"use client";

import { useMemo, useState, useTransition } from "react";
import { BLOCKS, POS_KINDS, posTotal, type Pos, type PosKind } from "@/lib/positions";
import { addPositions, deletePositions, importRequest, reorderPositions, updatePosition, type NewPos } from "../../position-actions";

export type CatalogCat = { id: string; name: string; parentId: string | null };
export type CatalogArticle = { id: string; number: string | null; name: string; categoryId: string | null; rentalPrice: number | null; unit: string; quantity: number };

const eur = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const DRAG = "application/x-ff-pos";
type DragData = { t: "article"; id: string } | { t: "block"; kind: PosKind } | { t: "row"; id: string };

/** Positionen eines Jobs: links Artikelbaum und Bausteine, rechts die Positionsliste. Ziehen oder Klicken fügt ein. */
export function PositionsEditor({ bookingId, initial, cats, articles, readOnly }: { bookingId: string; initial: Pos[]; cats: CatalogCat[]; articles: CatalogArticle[]; readOnly?: boolean }) {
  const [rows, setRows] = useState<Pos[]>(initial);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [over, setOver] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<Pos[]>) => start(async () => setRows(await fn()));

  const children = useMemo(() => {
    const m = new Map<string | null, CatalogCat[]>();
    cats.forEach((c) => m.set(c.parentId, [...(m.get(c.parentId) ?? []), c]));
    return m;
  }, [cats]);
  const artsIn = (catId: string | null) => articles.filter((a) => a.categoryId === catId);
  const countIn = (catId: string): number => artsIn(catId).length + (children.get(catId) ?? []).reduce((n, c) => n + countIn(c.id), 0);
  const hits = q.trim()
    ? articles.filter((a) => `${a.number ?? ""} ${a.name}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 80)
    : null;

  const insert = (d: DragData, beforeId: string | null) => {
    if (readOnly) return;
    if (d.t === "row") {
      if (d.id === beforeId) return;
      const moving = rows.find((r) => r.id === d.id)!;
      const rest = rows.filter((r) => r.id !== d.id);
      const idx = beforeId ? rest.findIndex((r) => r.id === beforeId) : rest.length;
      const next = [...rest.slice(0, idx), moving, ...rest.slice(idx)];
      setRows(next);
      run(() => reorderPositions(bookingId, next.map((r) => r.id)));
      return;
    }
    const item: NewPos = d.t === "article" ? { kind: "ARTICLE", articleId: d.id } : { kind: d.kind };
    run(() => addPositions(bookingId, [item], beforeId));
  };
  const onDrop = (e: React.DragEvent, beforeId: string | null) => {
    e.preventDefault();
    e.stopPropagation();
    setOver(null);
    try {
      insert(JSON.parse(e.dataTransfer.getData(DRAG)) as DragData, beforeId);
    } catch {}
  };
  const dragStart = (d: DragData) => (e: React.DragEvent) => {
    e.dataTransfer.setData(DRAG, JSON.stringify(d));
    e.dataTransfer.effectAllowed = d.t === "row" ? "move" : "copy";
  };
  const patch = (id: string, p: Partial<Pos>) => {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...p } : r)));
    run(() => updatePosition(bookingId, id, p));
  };

  // Summen: Zwischensumme = Summe seit der letzten Zwischensumme
  let pos = 0;
  let running = 0;
  const view = rows.map((r) => {
    const def = POS_KINDS[r.kind as PosKind] ?? POS_KINDS.RENT_FREE;
    const total = posTotal(r);
    running += total;
    let sub: number | null = null;
    if (r.kind === "SUBTOTAL") {
      sub = running;
      running = 0;
    }
    return { r, def, total, sub, no: def.priced ? ++pos : null };
  });
  const net = rows.reduce((n, r) => n + posTotal(r), 0);

  const Tree = ({ parent, depth }: { parent: string | null; depth: number }) => (
    <>
      {(children.get(parent) ?? []).map((c) => {
        const isOpen = open.has(c.id);
        return (
          <div key={c.id}>
            <button
              type="button"
              onClick={() => setOpen((o) => { const n = new Set(o); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })}
              className="flex w-full items-center gap-1.5 rounded px-1 py-1 text-left text-sm hover:bg-neutral-800"
              style={{ paddingLeft: 4 + depth * 14 }}
            >
              <span className="w-3 text-neutral-500">{isOpen ? "▾" : "▸"}</span>
              <span>{isOpen ? "📂" : "📁"}</span>
              <span className="flex-1">{c.name}</span>
              <span className="text-[10px] text-neutral-500">{countIn(c.id)}</span>
            </button>
            {isOpen && (
              <>
                <Tree parent={c.id} depth={depth + 1} />
                {artsIn(c.id).map((a) => <ArticleRow key={a.id} a={a} depth={depth + 1} />)}
              </>
            )}
          </div>
        );
      })}
    </>
  );
  const ArticleRow = ({ a, depth }: { a: CatalogArticle; depth: number }) => (
    <div
      draggable={!readOnly}
      onDragStart={dragStart({ t: "article", id: a.id })}
      onDoubleClick={() => insert({ t: "article", id: a.id }, null)}
      className="group flex cursor-grab items-center gap-1.5 rounded px-1 py-0.5 text-xs hover:bg-neutral-800 active:cursor-grabbing"
      style={{ paddingLeft: 22 + depth * 14 }}
      title="In die Positionen ziehen oder doppelklicken"
    >
      <span className="w-10 shrink-0 font-mono text-[10px] text-neutral-500">{a.number}</span>
      <span className="flex-1">{a.name}</span>
      <span className="text-[10px] text-neutral-600">{a.quantity}</span>
      {!readOnly && <button type="button" onClick={() => insert({ t: "article", id: a.id }, null)} className="rounded px-1 text-amber-400 opacity-0 group-hover:opacity-100">＋</button>}
    </div>
  );

  return (
    <div className="flex flex-col gap-4 lg:flex-row">
      {!readOnly && (
        <aside className="shrink-0 space-y-3 lg:sticky lg:top-12 lg:max-h-[calc(100vh-4rem)] lg:w-80 lg:overflow-y-auto">
          <div className="rounded-xl border border-neutral-800 p-2">
            <div className="mb-1 px-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Bausteine</div>
            <div className="grid grid-cols-2 gap-1">
              {BLOCKS.map((k) => (
                <div key={k} draggable onDragStart={dragStart({ t: "block", kind: k })} onDoubleClick={() => insert({ t: "block", kind: k }, null)} className="cursor-grab rounded bg-neutral-800 px-2 py-1 text-xs hover:bg-neutral-700" title="Ziehen oder doppelklicken">
                  {POS_KINDS[k].label}
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-neutral-800 p-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Artikel suchen (Name oder Nr.) …" className="input !py-1.5 text-sm" />
            <div className="mt-2">
              {hits ? (
                <>
                  {hits.map((a) => <ArticleRow key={a.id} a={a} depth={-1} />)}
                  {hits.length === 0 && <p className="p-2 text-xs text-neutral-500">Nichts gefunden.</p>}
                </>
              ) : (
                <>
                  <Tree parent={null} depth={0} />
                  {artsIn(null).length > 0 && (
                    <>
                      <div className="mt-2 px-1 text-[11px] uppercase text-neutral-500">ohne Kategorie</div>
                      {artsIn(null).map((a) => <ArticleRow key={a.id} a={a} depth={0} />)}
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        </aside>
      )}

      <div className="min-w-0 flex-1 space-y-2">
        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => run(() => importRequest(bookingId))} className="btn-ghost !py-1.5 text-sm" disabled={pending}>⤓ Anfrage importieren</button>
            {selected.size > 0 && (
              <button type="button" onClick={() => { run(() => deletePositions(bookingId, [...selected])); setSelected(new Set()); }} className="btn-ghost !py-1.5 text-sm text-red-300">{selected.size} markierte löschen</button>
            )}
            <span className="ml-auto text-xs text-neutral-500">{pending ? "speichert …" : `${rows.length} Zeilen`}</span>
          </div>
        )}
        <div
          className={`overflow-x-auto rounded-xl border ${over === "end" ? "border-amber-500" : "border-neutral-800"}`}
          onDragOver={(e) => { if (!readOnly) { e.preventDefault(); setOver((o) => o ?? "end"); } }}
          onDragLeave={() => setOver(null)}
          onDrop={(e) => onDrop(e, null)}
        >
          <table className="w-full text-sm">
            <thead className="bg-neutral-900 text-left text-xs text-neutral-400">
              <tr>
                <th className="w-6 p-2" />
                <th className="p-2">Pos</th>
                <th className="p-2">Nr.</th>
                <th className="p-2">Bezeichnung</th>
                <th className="p-2 text-right">Menge</th>
                <th className="p-2">Einh.</th>
                <th className="p-2 text-right">Tage</th>
                <th className="p-2 text-right">Einzelpreis</th>
                <th className="p-2 text-right">Gesamt</th>
                <th className="p-2" title="Zumiete">Zum.</th>
              </tr>
            </thead>
            <tbody>
              {view.map(({ r, def, total, sub, no }) => {
                const num = (k: "quantity" | "days" | "unitPrice", cls = "w-16") => (
                  <input
                    key={`${r.id}${k}${r[k]}`}
                    defaultValue={String(r[k]).replace(".", ",")}
                    disabled={readOnly}
                    onBlur={(e) => {
                      const v = parseFloat(e.target.value.replace(",", "."));
                      if (Number.isFinite(v) && v !== r[k]) patch(r.id, { [k]: v });
                    }}
                    className={`${cls} rounded bg-transparent px-1 py-0.5 text-right hover:bg-neutral-800 focus:bg-neutral-800 focus:outline-none`}
                  />
                );
                return (
                  <tr
                    key={r.id}
                    draggable={!readOnly}
                    onDragStart={dragStart({ t: "row", id: r.id })}
                    onDragOver={(e) => { if (!readOnly) { e.preventDefault(); e.stopPropagation(); setOver(r.id); } }}
                    onDrop={(e) => onDrop(e, r.id)}
                    className={`border-t ${over === r.id ? "border-t-2 border-t-amber-500" : "border-neutral-800"} ${r.kind === "HEADING" ? "bg-neutral-900" : ""} ${r.kind === "SUBTOTAL" ? "bg-neutral-900/60" : ""} ${selected.has(r.id) ? "bg-amber-500/10" : ""}`}
                  >
                    <td className="p-1 text-center">
                      {!readOnly && <input type="checkbox" checked={selected.has(r.id)} onChange={(e) => setSelected((s) => { const n = new Set(s); if (e.target.checked) n.add(r.id); else n.delete(r.id); return n; })} className="accent-amber-500" />}
                    </td>
                    <td className="cursor-grab p-2 text-xs text-neutral-500">{no ?? ""}</td>
                    <td className="p-2 font-mono text-xs text-neutral-400">{r.number ?? ""}</td>
                    <td className="p-1" colSpan={r.kind === "HEADING" || r.kind === "NOTE" ? 6 : r.kind === "SUBTOTAL" ? 5 : 1}>
                      {r.kind === "NOTE" ? (
                        <textarea key={r.id + r.name} defaultValue={r.name} disabled={readOnly} rows={2} onBlur={(e) => e.target.value !== r.name && patch(r.id, { name: e.target.value })} className="w-full rounded bg-transparent px-1 text-sm italic text-neutral-300 hover:bg-neutral-800 focus:bg-neutral-800 focus:outline-none" />
                      ) : (
                        <input
                          key={r.id + r.name}
                          defaultValue={r.name}
                          disabled={readOnly}
                          onBlur={(e) => e.target.value !== r.name && patch(r.id, { name: e.target.value })}
                          className={`w-full rounded bg-transparent px-1 py-0.5 hover:bg-neutral-800 focus:bg-neutral-800 focus:outline-none ${r.kind === "HEADING" ? "text-base font-bold" : r.kind === "SUBTOTAL" ? "text-right font-semibold" : ""}`}
                        />
                      )}
                      {def.priced && r.kind !== "ARTICLE" && <span className="px-1 text-[10px] uppercase text-neutral-500">{def.short}</span>}
                    </td>
                    {def.priced && (
                      <>
                        <td className="p-1 text-right">{num("quantity")}</td>
                        <td className="p-1"><input key={r.id + r.unit} defaultValue={r.unit} disabled={readOnly} onBlur={(e) => e.target.value !== r.unit && patch(r.id, { unit: e.target.value })} className="w-12 rounded bg-transparent px-1 hover:bg-neutral-800 focus:outline-none" /></td>
                        <td className="p-1 text-right">{def.rent ? num("days", "w-12") : <span className="px-1 text-neutral-600">–</span>}</td>
                        <td className="p-1 text-right">{num("unitPrice", "w-20")}</td>
                        <td className="whitespace-nowrap p-2 text-right">{eur(total)}</td>
                        <td className="p-2 text-center"><input type="checkbox" checked={r.rentIn} disabled={readOnly} onChange={(e) => patch(r.id, { rentIn: e.target.checked })} title="Zumietartikel" className="accent-sky-500" /></td>
                      </>
                    )}
                    {r.kind === "SUBTOTAL" && (
                      <>
                        <td className="whitespace-nowrap p-2 text-right font-semibold">{eur(sub ?? 0)}</td>
                        <td />
                      </>
                    )}
                    {(r.kind === "HEADING" || r.kind === "NOTE") && <td />}
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={10} className="p-10 text-center text-neutral-500">
                    Noch keine Positionen. Klicke auf „Anfrage importieren“ oder ziehe Artikel und Bausteine von links hierher.
                  </td>
                </tr>
              )}
            </tbody>
            {rows.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-neutral-700 bg-neutral-900">
                  <td colSpan={8} className="p-2 text-right font-semibold">Summe netto</td>
                  <td className="whitespace-nowrap p-2 text-right font-bold">{eur(net)}</td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        {!readOnly && <p className="text-xs text-neutral-500">Zeilen per Ziehen umsortieren. Felder direkt anklicken und ändern; gespeichert wird beim Verlassen des Feldes. „Zum.“ markiert Zumietartikel.</p>}
      </div>
    </div>
  );
}
