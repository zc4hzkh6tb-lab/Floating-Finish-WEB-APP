"use client";

import Link from "next/link";
import { memo, useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { COLS, importCsv, normalizeCell, parseCell, parseCsv, type ArticleRow, type CatRef, type Cells, type Col, type ColKey, type RowError } from "@/lib/articleTable";
import { ARTICLE_KIND } from "@/lib/labels";
import { TRACKING } from "@/lib/tracking";
import type { Level } from "@/lib/perms";
import { saveArticleRows } from "../../lager-actions";

type Draft = { key: string; cells: Cells };
const EMPTY: Cells = {};
const BLANKS = 3; // leere Zeilen, die immer bereitstehen
const filled = (c: Cells) => Object.values(c).some((v) => v?.trim());
const TECH: ColKey[] = ["weightKg", "lengthCm", "widthCm", "heightCm", "powerW"];

/** Alle Artikel zum Durchtippen: eine Zeile je Artikel, neue oben. Änderungen und CSV-Importe bleiben offen, bis gespeichert wird. */
export function ArticleTable({ rows, cats, level }: { rows: ArticleRow[]; cats: CatRef[]; level: Level }) {
  const readOnly = level === "VIEW";
  const seq = useRef(0);
  const blank = useCallback((n: number): Draft[] => Array.from({ length: n }, () => ({ key: `neu-${++seq.current}`, cells: {} })), []);
  const [edits, setEdits] = useState<Record<string, Cells>>({});
  const [drafts, setDrafts] = useState<Draft[]>(() => Array.from({ length: BLANKS }, (_, i) => ({ key: `start-${i}`, cells: {} })));
  const [errors, setErrors] = useState<RowError[]>([]);
  const [info, setInfo] = useState<{ text: string; warnings: string[]; ok?: boolean } | null>(null);
  const [more, setMore] = useState(false);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [only, setOnly] = useState("");
  const [pending, start] = useTransition();
  const file = useRef<HTMLInputElement>(null);

  const cols = useMemo(() => COLS.filter((c) => more || !c.more), [more]);
  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const newRows = drafts.filter((d) => filled(d.cells));
  const changedIds = Object.keys(edits).filter((id) => byId.has(id));
  const dirty = newRows.length + changedIds.length;

  // Ungespeichertes nicht versehentlich verlieren
  useEffect(() => {
    if (!dirty) return;
    const leave = (e: BeforeUnloadEvent) => e.preventDefault();
    const click = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.("a[href]");
      if (!a || a.hasAttribute("download") || a.getAttribute("target") === "_blank" || e.ctrlKey || e.metaKey) return;
      if (!window.confirm("Es gibt ungespeicherte Änderungen in der Artikeltabelle. Seite trotzdem verlassen?")) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener("beforeunload", leave);
    document.addEventListener("click", click, true);
    return () => { window.removeEventListener("beforeunload", leave); document.removeEventListener("click", click, true); };
  }, [dirty]);

  const setCells = useCallback((changes: { key: string; cells: Cells }[]) => {
    const touched = new Set(changes.map((c) => c.key));
    setErrors((es) => (es.some((e) => touched.has(e.key)) ? es.filter((e) => !touched.has(e.key)) : es));
    setEdits((cur) => {
      const next = { ...cur };
      for (const { key, cells } of changes) {
        const base = byId.get(key);
        if (!base) continue;
        const merged: Cells = { ...next[key], ...cells };
        for (const k of Object.keys(merged) as ColKey[]) if (merged[k] === base.cells[k]) delete merged[k];
        if (Object.keys(merged).length) next[key] = merged;
        else delete next[key];
      }
      return next;
    });
    setDrafts((ds) => {
      const map = new Map(changes.map((c) => [c.key, c.cells]));
      if (!ds.some((d) => map.has(d.key))) return ds;
      const next = ds.map((d) => (map.has(d.key) ? { ...d, cells: { ...d.cells, ...map.get(d.key) } } : d));
      const free = next.filter((d) => !filled(d.cells)).length;
      return free < BLANKS ? [...next, ...blank(BLANKS - free)] : next;
    });
  }, [byId, blank]);

  const visible = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) => {
      const c = { ...r.cells, ...edits[r.id] };
      if (s && !`${c.number} ${c.name} ${c.internalName} ${c.manufacturer} ${c.model}`.toLowerCase().includes(s)) return false;
      if (cat && c.category !== cat && !c.category.startsWith(`${cat} › `)) return false;
      if (only === "offen" && !edits[r.id]) return false;
      if (only === "technik" && !TECH.some((k) => !c[k] && !(k === "powerW" && c.kind === ARTICLE_KIND.KABEL))) return false;
      return true;
    });
  }, [rows, edits, q, cat, only]);

  // Aktueller Stand für die Einfüge-Funktion, ohne alle Zeilen neu zu zeichnen
  const live = useRef({ drafts, visible, cols });
  live.current = { drafts, visible, cols };

  /** Aus Excel kopierte Zellen ab der angeklickten Zelle verteilen. */
  const paste = useCallback((key: string, col: ColKey, text: string) => {
    const { drafts, visible, cols } = live.current;
    const grid = parseCsv(text, "\t");
    const from = cols.findIndex((c) => c.key === col);
    const toCells = (line: string[]) => {
      const cells: Cells = {};
      line.forEach((v, i) => { const c = cols[from + i]; if (c) cells[c.key] = normalizeCell(c.key, v, cats); });
      return cells;
    };
    const di = drafts.findIndex((d) => d.key === key);
    if (di >= 0) {
      const extra = blank(Math.max(0, di + grid.length - drafts.length));
      if (extra.length) setDrafts((ds) => [...ds, ...extra]);
      const keys = [...drafts, ...extra].slice(di).map((d) => d.key);
      setCells(grid.map((line, i) => ({ key: keys[i], cells: toCells(line) })));
      return;
    }
    const vi = visible.findIndex((r) => r.id === key);
    const targets = visible.slice(vi, vi + grid.length);
    setCells(targets.map((r, i) => {
      const cells = toCells(grid[i]);
      if (r.set === "loose") { delete cells.quantity; delete cells.tracking; }
      return { key: r.id, cells };
    }));
    if (targets.length < grid.length) setInfo({ text: `${grid.length - targets.length} eingefügte Zeilen passten nicht mehr in die Liste. Neue Artikel bitte oben in den leeren Zeilen einfügen.`, warnings: [] });
  }, [blank, cats, setCells]);

  const importFile = async (f: File) => {
    const buf = await f.arrayBuffer();
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(buf);
    } catch {
      text = new TextDecoder("windows-1252").decode(buf); // ältere Excel-Dateien
    }
    // Offene Änderungen und neue Zeilen zählen beim Abgleich mit, damit ein zweiter Import nichts verdoppelt
    const current: ArticleRow[] = [
      ...rows.map((r) => (edits[r.id] ? { ...r, cells: { ...r.cells, ...edits[r.id] } } : r)),
      ...newRows.map((d) => ({ id: d.key, set: "none" as const, cells: { ...(Object.fromEntries(COLS.map((c) => [c.key, ""])) as Record<ColKey, string>), ...d.cells } })),
    ];
    const res = importCsv(text, current, cats);
    setCells([...res.edits].map(([key, cells]) => ({ key, cells })));
    if (res.added.length) setDrafts((ds) => [...ds.filter((d) => filled(d.cells)), ...res.added.map((cells) => ({ ...blank(1)[0], cells })), ...blank(BLANKS)]);
    if ([...res.edits.values(), ...res.added].some((c) => COLS.some((x) => x.more && c[x.key]))) setMore(true);
    const parts = [`${res.added.length} neue`, `${res.changed} geänderte`, `${res.same} unveränderte Artikel`];
    setInfo({ text: `„${f.name}“ gelesen: ${parts.join(", ")}.${res.added.length + res.changed ? " Noch nichts gespeichert, bitte prüfen und dann speichern." : ""}`, warnings: res.warnings });
  };

  const save = () => start(async () => {
    const input = [...newRows.map((d) => ({ key: d.key, id: null, cells: d.cells })), ...changedIds.map((id) => ({ key: id, id, cells: edits[id] }))];
    const res = await saveArticleRows(input);
    if (!res) return; // zur Genehmigung eingereicht, die Seite lädt neu
    setErrors(res.errors);
    if (res.errors.length) {
      setInfo({ text: "Noch nichts gespeichert. Bitte die rot markierten Felder prüfen.", warnings: res.errors.slice(0, 12).map((e) => { const c = { ...byId.get(e.key)?.cells, ...edits[e.key], ...drafts.find((d) => d.key === e.key)?.cells }; return `${c.name || c.manufacturer || "Neue Zeile"}: ${e.msg}`; }).concat(res.errors.length > 12 ? [`… und ${res.errors.length - 12} weitere`] : []) });
      return;
    }
    setEdits({});
    setDrafts(blank(BLANKS));
    setInfo({ text: `Gespeichert: ${res.created} neue, ${res.updated} geänderte Artikel.`, warnings: [], ok: true });
  });
  const discard = () => {
    if (!window.confirm(`${dirty} ungespeicherte Zeilen verwerfen?`)) return;
    setEdits({}); setDrafts(blank(BLANKS)); setErrors([]); setInfo(null);
  };

  const errorsByRow = useMemo(() => {
    const m = new Map<string, RowError[]>();
    for (const e of errors) m.set(e.key, [...(m.get(e.key) ?? []), e]);
    return m;
  }, [errors]);

  // Enter = gleiche Spalte, nächste Zeile
  const keyDown = (e: React.KeyboardEvent) => {
    const el = e.target as HTMLElement;
    if (e.key !== "Enter" || !el.dataset.c) return;
    e.preventDefault();
    let tr = el.closest("tr")?.[e.shiftKey ? "previousElementSibling" : "nextElementSibling"];
    while (tr && !tr.querySelector(`[data-c="${el.dataset.c}"]`)) tr = tr[e.shiftKey ? "previousElementSibling" : "nextElementSibling"];
    const next = tr?.querySelector<HTMLInputElement>(`[data-c="${el.dataset.c}"]`);
    next?.focus();
    if (next && next.type === "text") next.select();
  };

  return (
    <div className="mt-4 space-y-3">
      <p className="max-w-4xl text-sm text-neutral-400">Ein Artikel pro Zeile. Zum Start reichen Hersteller, Artikelname und interne Bezeichnung, der Rest kann später kommen. Enter springt in die nächste Zeile. Aus Excel kopierte Zellen kannst du direkt einfügen.</p>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Suchen …" className="input !w-52 !py-1.5" />
        <select value={cat} onChange={(e) => setCat(e.target.value)} className="input !w-auto !py-1.5"><option value="">alle Kategorien</option>{cats.map((c) => <option key={c.id} value={c.path}>{c.path}</option>)}</select>
        <select value={only} onChange={(e) => setOnly(e.target.value)} className="input !w-auto !py-1.5"><option value="">alle Artikel</option><option value="technik">Gewicht, Größe oder Strom fehlt</option><option value="offen">nur ungespeicherte</option></select>
        <label className="flex items-center gap-2"><input type="checkbox" checked={more} onChange={(e) => setMore(e.target.checked)} className="size-4 accent-amber-500" />weitere Spalten (Preise, Lagerplatz …)</label>
        <span className="ml-auto flex flex-wrap gap-2">
          {!readOnly && <button type="button" onClick={() => file.current?.click()} className="btn-ghost !py-1.5">⤒ CSV importieren</button>}
          <input ref={file} type="file" accept=".csv,.txt,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void importFile(f); }} />
          <a href="/backoffice/inventar/export" download className="btn-ghost !py-1.5">⤓ CSV exportieren</a>
          <a href="/backoffice/inventar/export?leer=1" download className="btn-ghost !py-1.5">Leere Vorlage</a>
        </span>
      </div>
      {info && (
        <div role="status" className={`rounded-lg border px-3 py-2 text-sm ${info.ok ? "border-emerald-700 bg-emerald-500/10 text-emerald-200" : errors.length ? "border-red-800 bg-red-950/40 text-red-200" : "border-amber-700 bg-amber-500/10 text-amber-200"}`}>
          <div className="flex justify-between gap-3"><span>{info.text}</span><button type="button" onClick={() => setInfo(null)} className="text-xs" aria-label="Hinweis schließen">✕</button></div>
          {info.warnings.length > 0 && <ul className="mt-1 max-h-40 list-disc overflow-auto pl-5 text-xs">{info.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border border-neutral-800" onKeyDown={keyDown}>
        <table className="text-sm">
          <thead className="bg-neutral-900 text-left text-xs text-neutral-400">
            <tr>{cols.map((c) => <th key={c.key} title={c.hint} className={`p-2 align-bottom ${c.key === "name" ? "z-10 bg-neutral-900" : ""}`} style={{ minWidth: c.width, ...(c.key === "name" ? { position: "sticky", left: 0 } : {}) }}>{c.label}</th>)}<th className="p-2">Details</th></tr>
          </thead>
          <tbody>
            {!readOnly && drafts.map((d) => <Row key={d.key} rowKey={d.key} base={EMPTY} edits={d.cells} cols={cols} cats={cats} errors={errorsByRow.get(d.key)} setCells={setCells} paste={paste} isNew />)}
            {visible.map((r) => <Row key={r.id} rowKey={r.id} base={r.cells} edits={edits[r.id] ?? EMPTY} set={r.set} cols={cols} cats={cats} errors={errorsByRow.get(r.id)} setCells={setCells} paste={paste} readOnly={readOnly} />)}
          </tbody>
        </table>
      </div>
      <datalist id="ff-kategorien">{cats.map((c) => <option key={c.id} value={c.path} />)}</datalist>
      <datalist id="ff-fuehrung">{Object.values(TRACKING).map((l) => <option key={l} value={l} />)}</datalist>
      <datalist id="ff-arten">{Object.values(ARTICLE_KIND).map((l) => <option key={l} value={l} />)}</datalist>
      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t border-neutral-800 bg-neutral-950 py-3 text-sm">
        {!readOnly && <button type="button" onClick={save} disabled={!dirty || pending} className="btn-primary !px-4 !py-2 text-sm">{pending ? "Speichert …" : level === "REQUEST" ? "Zur Genehmigung einreichen" : "Speichern"}</button>}
        {dirty > 0 && <button type="button" onClick={discard} disabled={pending} className="btn-ghost">Verwerfen</button>}
        <span className="text-neutral-400">{dirty ? `${newRows.length} neue, ${changedIds.length} geänderte Zeilen offen` : `${visible.length} von ${rows.length} Artikeln`}</span>
      </div>
    </div>
  );
}

type RowProps = { rowKey: string; base: Cells; edits: Cells; set?: ArticleRow["set"]; cols: Col[]; cats: CatRef[]; errors?: RowError[]; setCells: (c: { key: string; cells: Cells }[]) => void; paste: (key: string, col: ColKey, text: string) => void; isNew?: boolean; readOnly?: boolean };
const Row = memo(function Row({ rowKey, base, edits, set, cols, cats, errors, setCells, paste, isNew, readOnly }: RowProps) {
  const active = isNew && filled(edits);
  return (
    <tr className={`border-t border-neutral-800 ${isNew ? "bg-emerald-950/20" : ""}`}>
      {cols.map((c) => {
        const value = edits[c.key] ?? base[c.key] ?? "";
        const changed = c.key in edits && !isNew;
        const check = c.key in edits || (active && c.key === "name") ? parseCell(c.key, value, cats) : null;
        const error = errors?.find((e) => e.col === c.key)?.msg ?? (check && "error" in check ? check.error : null);
        const tone = error ? "bg-red-900/50 ring-1 ring-red-500" : changed ? "bg-amber-500/20" : "";
        const cell = `p-0.5 ${c.key === "name" ? "sticky left-0 z-[1] bg-neutral-950" : ""}`;
        const label = `${c.label}${base.name ? ` von ${base.name}` : ", neuer Artikel"}`;
        const set1 = (v: string) => setCells([{ key: rowKey, cells: { [c.key]: v } }]);
        if (c.key === "tracking" && set === "loose") return <td key={c.key} />;
        if (c.key === "quantity" && set === "loose") return <td key={c.key} className="px-2 text-right text-xs text-neutral-500" title="Loses Set: Bestand kommt aus den Teilen">Set</td>;
        if (c.type === "yes") return <td key={c.key} className={`${cell} text-center`}><input type="checkbox" data-c={c.key} aria-label={label} checked={value === "ja"} disabled={readOnly} onChange={(e) => set1(e.target.checked ? "ja" : "")} className={`size-4 accent-amber-500 ${changed ? "ring-2 ring-amber-500" : ""}`} /></td>;
        // Ungültige Datumsangaben (z. B. aus CSV) als Text zeigen, damit sie sichtbar bleiben
        const date = c.type === "date" && (!value || /^\d{4}-\d\d-\d\d$/.test(value));
        return (
          <td key={c.key} className={cell}>
            <input
              type={date ? "date" : "text"}
              data-c={c.key}
              aria-label={label}
              aria-invalid={!!error}
              title={error ?? (changed ? `vorher: ${base[c.key] || "leer"}` : undefined)}
              value={value}
              disabled={readOnly}
              placeholder={isNew && !active && c.key === "name" ? "Neuer Artikel …" : undefined}
              list={c.type === "category" ? "ff-kategorien" : c.type === "kind" ? "ff-arten" : c.type === "tracking" ? "ff-fuehrung" : undefined}
              inputMode={c.type === "num" || c.type === "int" ? "decimal" : undefined}
              onChange={(e) => set1(e.target.value)}
              onBlur={(e) => { const v = normalizeCell(c.key, e.target.value, cats); if (c.key in edits && v !== e.target.value) set1(v); }}
              onPaste={(e) => { const t = e.clipboardData.getData("text/plain"); if (/[\t\n]/.test(t.replace(/\r?\n$/, ""))) { e.preventDefault(); paste(rowKey, c.key, t); } }}
              className={`w-full rounded border border-transparent bg-transparent px-1.5 py-1 outline-none hover:border-neutral-700 focus:border-amber-500 ${c.type === "num" || c.type === "int" ? "text-right" : ""} ${tone}`}
            />
          </td>
        );
      })}
      <td className="whitespace-nowrap px-2 text-xs">
        {isNew ? (active && <button type="button" onClick={() => setCells([{ key: rowKey, cells: Object.fromEntries(Object.keys(edits).map((k) => [k, ""])) }])} className="text-red-400">leeren</button>) : (
          <><Link href={`/backoffice/inventar/${rowKey}`} className="text-amber-400 hover:underline">öffnen</Link>{set !== "none" && <span className={`ml-2 rounded px-1 text-[10px] ${set === "fixed" ? "bg-sky-900/60 text-sky-200" : "bg-violet-900/60 text-violet-200"}`}>{set === "fixed" ? "Einheit" : "Set"}</span>}</>
        )}
      </td>
    </tr>
  );
});
