"use client";

import { useEffect, useRef, useState } from "react";
import { IconGlyph, IconSvg, PLAN_ICONS } from "@/lib/planIcons";

export type Symbol = { id: string; name: string; icon: string; shape: string; prefix: string | null; color: string; kind: string; lineStyle?: string };
export type SymbolSet = { id: string; name: string; teamId: string | null; symbolIds: string[] };
type Item = { id: string; symbolId: string; name: string; icon?: string; shape?: string; prefix?: string | null; color: string; x: number; y: number; rot: number; label: string; group?: string };
type Line = { id: string; symbolId: string; name: string; color: string; style?: string; points: [number, number][]; label: string };
/** Fläche, z. B. Bahn, Sicherheitszone, Erdwall. Bereiche einer Vorlage teilen sich eine group und werden gemeinsam verschoben. */
type Zone = { id: string; x: number; y: number; w: number; h: number; label: string; fill: string; stroke: string; hatch?: boolean; group?: string };
export type PlanData = { bg?: string; items: Item[]; lines: Line[]; zones?: Zone[]; scale?: number; showLegend?: boolean; legend?: "off" | "plan" | "below"; hidden?: string[] };

/** Nächste freie Nummer für ein Kürzel, z. B. K3, wenn K1 und K2 schon im Plan sind. */
function nextLabel(items: Item[], prefix: string | null) {
  if (!prefix) return "";
  const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\d+)$`, "i");
  const used = new Set(items.map((i) => i.label.match(re)?.[1]).filter(Boolean).map(Number));
  let n = 1;
  while (used.has(n)) n++;
  return `${prefix}${n}`;
}

export const DASH: Record<string, string | undefined> = { solid: undefined, dashed: "16 8", dotted: "2 8", dashdot: "16 6 2 6" };
const LINE_LAYER = "Kabel & Linien";
const itemLayer = (i: { shape?: string }) => (i.shape ? (PLAN_ICONS[i.shape]?.group ?? "Sonstiges") : "Sonstiges");
const groupOf = (s: Symbol) => (s.kind === "LINE" ? "Kabel & Linien" : (PLAN_ICONS[s.shape]?.group ?? "Sonstiges"));
const W = 1000;
const H = 700;
const uid = () => Math.random().toString(36).slice(2, 10);
const lineLen = (pts: [number, number][]) => pts.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);

/** Bahnmaße in Metern. Vorgaben nach DTTO-Reglement (Farm Pulling 2018): 10 m Sicherheitszone je Seite, mind. 30 m Auslauf. */
export const TRACK_DEFAULTS = { vorstart: 20, bahn: 100, auslauf: 30, breite: 10, sicherheit: 10, erdwall: 5 };
type Track = typeof TRACK_DEFAULTS;

function buildTrack(t: Track, symbols: Symbol[]): { zones: Zone[]; items: Item[]; scale: number } {
  const total = t.vorstart + t.bahn + t.auslauf + t.erdwall;
  const scale = Math.floor(((W - 60) / total) * 10) / 10; // Pixel je Meter
  const height = (t.breite + 2 * t.sicherheit) * scale;
  const x0 = Math.round((W - total * scale) / 2);
  const y0 = Math.round((H - height) / 2);
  const g = uid();
  const m = (v: number) => Math.round(v * scale);
  const yTrack = y0 + m(t.sicherheit);
  const zones: Zone[] = [
    { id: uid(), group: g, x: x0, y: y0, w: m(total), h: m(t.sicherheit), label: `Sicherheitszone ${t.sicherheit} m`, fill: "#fee2e2", stroke: "#ef4444", hatch: true },
    { id: uid(), group: g, x: x0, y: yTrack + m(t.breite), w: m(total), h: m(t.sicherheit), label: `Sicherheitszone ${t.sicherheit} m`, fill: "#fee2e2", stroke: "#ef4444", hatch: true },
    { id: uid(), group: g, x: x0, y: yTrack, w: m(t.vorstart), h: m(t.breite), label: `Vorstart ${t.vorstart} m`, fill: "#e5e7eb", stroke: "#6b7280" },
    { id: uid(), group: g, x: x0 + m(t.vorstart), y: yTrack, w: m(t.bahn), h: m(t.breite), label: `Bahn ${t.bahn} m × ${t.breite} m`, fill: "#d6b88a", stroke: "#7c5a2a" },
    { id: uid(), group: g, x: x0 + m(t.vorstart + t.bahn), y: yTrack, w: m(t.auslauf), h: m(t.breite), label: `Auslauf ${t.auslauf} m`, fill: "#ecdcc0", stroke: "#a16207" },
    { id: uid(), group: g, x: x0 + m(t.vorstart + t.bahn + t.auslauf), y: y0, w: m(t.erdwall), h: height, label: "Erdwall", fill: "#78716c", stroke: "#44403c" },
    { id: uid(), group: g, x: x0 + m(t.vorstart) - 2, y: yTrack - 8, w: 4, h: m(t.breite) + 16, label: "Start", fill: "#16a34a", stroke: "#166534" },
    { id: uid(), group: g, x: x0 + m(t.vorstart + t.bahn) - 2, y: yTrack - 8, w: 4, h: m(t.breite) + 16, label: "100 m / Ziel", fill: "#111827", stroke: "#111827" },
  ];
  const items: Item[] = [];
  const laser = symbols.find((s) => s.shape === "LASER");
  if (laser) items.push({ id: uid(), group: g, symbolId: laser.id, name: laser.name, shape: laser.shape, prefix: laser.prefix, color: laser.color, x: x0 + m(t.vorstart + t.bahn + t.auslauf) - 26, y: yTrack + m(t.breite) / 2, rot: 0, label: "" });
  const sled = symbols.find((s) => s.shape === "SLED");
  if (sled) items.push({ id: uid(), group: g, symbolId: sled.id, name: sled.name, shape: sled.shape, prefix: sled.prefix, color: sled.color, x: x0 + m(t.vorstart) + 26, y: yTrack + m(t.breite) / 2, rot: 0, label: "" });
  return { zones, items, scale };
}

/** Zeicheneditor für Aufbaupläne: Symbole, Kabelwege, Flächen (Bahn-Vorlage), Hintergrundbild, Legende, Maßstab. */
export default function PlanEditor({
  symbols,
  sets = [],
  defaultSetId,
  initial,
  readOnly,
  onSave,
}: {
  symbols: Symbol[];
  sets?: SymbolSet[];
  defaultSetId?: string | null;
  initial: PlanData;
  readOnly?: boolean;
  onSave?: (d: PlanData) => Promise<void>;
}) {
  const [data, setData] = useState<PlanData>({ ...initial, items: initial?.items ?? [], lines: initial?.lines ?? [], zones: initial?.zones ?? [] });
  const [tool, setTool] = useState<string | null>(null); // Symbol-ID oder null = Auswahl
  const [draft, setDraft] = useState<[number, number][]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved">("idle");
  const [setId, setSetId] = useState<string>(defaultSetId ?? "all");
  const [trackForm, setTrackForm] = useState<Track | null>(null);
  const drag = useRef<{ id: string; dx: number; dy: number; group?: string; last?: [number, number] } | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (defaultSetId) return;
    try {
      const s = localStorage.getItem("ff_symbol_set");
      if (s && (s === "all" || sets.some((x) => x.id === s))) setSetId(s);
    } catch {}
  }, [defaultSetId, sets]);
  const chooseSet = (id: string) => {
    setSetId(id);
    try {
      localStorage.setItem("ff_symbol_set", id);
    } catch {}
  };

  const activeSym = symbols.find((s) => s.id === tool);
  const activeSet = sets.find((s) => s.id === setId);
  const palette = activeSet ? symbols.filter((s) => activeSet.symbolIds.includes(s.id)) : symbols;
  const hidden = new Set(data.hidden ?? []);
  const legendMode = data.legend ?? (data.showLegend ? "plan" : "off");
  const layers = [...new Set([...data.items.map(itemLayer), ...(data.lines.length ? [LINE_LAYER] : []), ...((data.zones ?? []).length ? ["Strecke"] : [])])];
  const toggleLayer = (l: string) => change((d) => { const h = new Set(d.hidden ?? []); if (h.has(l)) h.delete(l); else h.add(l); return { ...d, hidden: [...h] }; });
  const zones = hidden.has("Strecke") ? [] : (data.zones ?? []);
  const shownItems = data.items.filter((i) => !hidden.has(itemLayer(i)));
  const shownLines = hidden.has(LINE_LAYER) ? [] : data.lines;
  const meters = (px: number) => (data.scale ? Math.round(px / data.scale) : null);

  const pt = (e: React.PointerEvent | React.MouseEvent): [number, number] => {
    const r = svg.current!.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * W), Math.round(((e.clientY - r.top) / r.height) * H)];
  };
  const change = (fn: (d: PlanData) => PlanData) => {
    setData(fn);
    setSaving("idle");
  };

  function onCanvasClick(e: React.MouseEvent) {
    if (readOnly || !activeSym) return;
    const [x, y] = pt(e);
    if (activeSym.kind === "LINE") setDraft((d) => [...d, [x, y]]);
    else {
      const it: Item = { id: uid(), symbolId: activeSym.id, name: activeSym.name, shape: activeSym.shape, prefix: activeSym.prefix, color: activeSym.color, x, y, rot: 0, label: nextLabel(data.items, activeSym.prefix) };
      change((d) => ({ ...d, items: [...d.items, it] }));
      setSel(it.id);
    }
  }
  function finishLine() {
    if (activeSym && draft.length >= 2) {
      const ln: Line = { id: uid(), symbolId: activeSym.id, name: activeSym.name, color: activeSym.color, style: activeSym.lineStyle ?? "solid", points: draft, label: "" };
      change((d) => ({ ...d, lines: [...d.lines, ln] }));
      setSel(ln.id);
    }
    setDraft([]);
  }
  function onBg(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1600 / img.width);
      const c = document.createElement("canvas");
      c.width = img.width * scale;
      c.height = img.height * scale;
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      change((d) => ({ ...d, bg: c.toDataURL("image/jpeg", 0.7) }));
    };
    img.src = URL.createObjectURL(file);
  }
  function insertTrack(t: Track) {
    const r = buildTrack(t, symbols);
    change((d) => ({ ...d, zones: [...(d.zones ?? []), ...r.zones], items: [...d.items, ...r.items], scale: r.scale }));
    setTrackForm(null);
  }

  const selItem = data.items.find((i) => i.id === sel);
  const selLine = data.lines.find((l) => l.id === sel);
  const selZone = zones.find((z) => z.id === sel);

  // Legende: was ist im Plan verwendet?
  const used = new Map<string, { name: string; icon?: string; shape?: string; color: string; line: boolean; style?: string; labels: string[]; count: number; length: number }>();
  shownItems.forEach((i) => {
    const u = used.get(i.symbolId) ?? { name: i.name, icon: i.icon, shape: i.shape, color: i.color, line: false, labels: [], count: 0, length: 0 };
    if (i.label) u.labels.push(i.label);
    u.count++;
    used.set(i.symbolId, u);
  });
  shownLines.forEach((l) => {
    const u = used.get(l.symbolId) ?? { name: l.name, color: l.color, line: true, style: l.style, labels: [], count: 0, length: 0 };
    u.count++;
    u.length += lineLen(l.points);
    used.set(l.symbolId, u);
  });
  const byNum = (a: string, b: string) => a.localeCompare(b, "de", { numeric: true });
  const legend = [...used.values()].sort((a, b) => Number(a.line) - Number(b.line));
  const cols = legend.length > 10 ? 2 : 1;
  const perCol = Math.ceil(legend.length / cols);
  const legendW = cols * 290;
  const legendH = 34 + perCol * 24;

  return (
    <div className="space-y-3">
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-neutral-800 bg-neutral-900/60 p-2 print:hidden">
          <button type="button" onClick={() => { setTool(null); setDraft([]); }} className={`rounded-md px-3 py-1.5 text-sm ${tool === null ? "bg-amber-500 text-black" : "bg-neutral-800"}`}>↖ Auswählen</button>
          <button type="button" onClick={() => setTrackForm(trackForm ? null : { ...TRACK_DEFAULTS })} className="rounded-md bg-neutral-800 px-3 py-1.5 text-sm">＋ Bahn-Vorlage</button>
          <label className="flex items-center gap-1.5 rounded-md bg-neutral-800 px-3 py-1.5 text-sm">
            Legende
            <select value={legendMode} onChange={(e) => change((d) => ({ ...d, legend: e.target.value as PlanData["legend"], showLegend: undefined }))} className="rounded bg-neutral-900 px-1">
              <option value="off">nur rechts</option>
              <option value="plan">im Plan</option>
              <option value="below">unter dem Plan (Druck)</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5 rounded-md bg-neutral-800 px-3 py-1.5 text-sm" title="Wie viele Pixel im Plan sind 1 Meter? Wird von der Bahn-Vorlage automatisch gesetzt.">
            Maßstab
            <input type="number" step="0.1" min="0" value={data.scale ?? ""} placeholder="px/m" onChange={(e) => change((d) => ({ ...d, scale: Number(e.target.value) || undefined }))} className="w-16 rounded bg-neutral-900 px-1 text-right" />
            px = 1 m
          </label>
          <label className="ml-auto cursor-pointer rounded-md bg-neutral-800 px-3 py-1.5 text-sm">Hintergrundbild<input type="file" accept="image/*" className="hidden" onChange={onBg} /></label>
          {data.bg && <button type="button" onClick={() => change((d) => ({ ...d, bg: undefined }))} className="rounded-md bg-neutral-800 px-3 py-1.5 text-sm">Bild entfernen</button>}
          <button type="button" onClick={() => window.print()} className="rounded-md bg-neutral-800 px-3 py-1.5 text-sm">Drucken / PDF</button>
          {onSave && (
            <button type="button" className="btn-primary !py-1.5 text-sm" onClick={async () => { setSaving("saving"); await onSave(data); setSaving("saved"); }}>
              {saving === "saving" ? "Speichert …" : saving === "saved" ? "Gespeichert ✓" : "Speichern"}
            </button>
          )}
        </div>
      )}
      {layers.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs print:hidden">
          <span className="text-neutral-500">Ebenen:</span>
          {layers.map((l) => (
            <button key={l} type="button" onClick={() => toggleLayer(l)} className={`rounded-full border px-2.5 py-1 ${hidden.has(l) ? "border-neutral-700 text-neutral-500 line-through" : "border-amber-600 bg-amber-500/10 text-amber-200"}`}>
              {hidden.has(l) ? "○" : "●"} {l}
            </button>
          ))}
          <span className="text-neutral-600">Ausgeblendete Ebenen fehlen auch in Legende und Druck.</span>
        </div>
      )}
      {trackForm && (
        <div className="rounded-xl border border-amber-700 bg-amber-950/20 p-3 text-sm print:hidden">
          <div className="mb-2 font-semibold">Bahn einfügen (Maße in Metern)</div>
          <div className="flex flex-wrap items-end gap-3">
            {(
              [
                ["vorstart", "Vorstart"],
                ["bahn", "Bahn"],
                ["auslauf", "Auslauf"],
                ["breite", "Bahnbreite"],
                ["sicherheit", "Sicherheitszone je Seite"],
                ["erdwall", "Erdwall"],
              ] as [keyof Track, string][]
            ).map(([k, l]) => (
              <label key={k} className="block"><span className="block text-xs text-neutral-400">{l}</span>
                <input type="number" min={0} value={trackForm[k]} onChange={(e) => setTrackForm({ ...trackForm, [k]: Number(e.target.value) || 0 })} className="input !w-24 !py-1" />
              </label>
            ))}
            <button type="button" className="btn-primary !py-1.5" onClick={() => insertTrack(trackForm)}>Einfügen</button>
          </div>
          <p className="mt-2 text-xs text-neutral-400">
            Vorgaben nach DTTO-Reglement Farm Pulling: 10 m Sicherheitszone rechts und links, mindestens 30 m Auslauf, Masten mind. 8 m von der Bahnkante. Bahnbreite ist im Reglement nicht festgelegt, 10 m ist üblich. Bitte vor Ort und mit dem aktuellen Reglement abgleichen.
          </p>
        </div>
      )}
      {activeSym?.kind === "LINE" && (
        <p className="text-sm text-amber-300 print:hidden">
          Linie „{activeSym.name}“: Punkte nacheinander anklicken, Doppelklick beendet.{" "}
          <button type="button" onClick={finishLine} className="underline">Linie fertig ({draft.length} Punkte{data.scale && draft.length > 1 ? `, ≈ ${meters(lineLen(draft))} m` : ""})</button>
        </p>
      )}
      {activeSym && activeSym.kind !== "LINE" && <p className="text-sm text-amber-300 print:hidden">Klicke in den Plan, um „{activeSym.name}“ zu setzen.</p>}
      <div className="flex flex-col gap-3 lg:flex-row">
        {!readOnly && (
          <div className="flex flex-col gap-2 lg:w-52 print:hidden">
            {sets.length > 0 && (
              <select value={setId} onChange={(e) => chooseSet(e.target.value)} className="input !py-1.5 text-sm" title="Symbol-Set">
                <option value="all">Alle Symbole</option>
                {sets.map((s) => <option key={s.id} value={s.id}>★ {s.name}</option>)}
              </select>
            )}
            <div className="flex max-h-[70vh] flex-row gap-3 overflow-auto lg:flex-col">
              {[...new Set(palette.map(groupOf))].map((g) => (
                <div key={g} className="min-w-40">
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{g}</div>
                  <div className="space-y-1">
                    {palette.filter((s) => groupOf(s) === g).map((s) => (
                      <button type="button" key={s.id} title={s.name} onClick={() => { setTool(s.id); setDraft([]); }} className={`flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-xs ${tool === s.id ? "bg-amber-500/20 ring-2 ring-amber-500" : "bg-neutral-800 hover:bg-neutral-700"}`}>
                        {s.kind === "LINE" ? (
                          <svg width="22" height="8" className="shrink-0"><line x1="1" y1="4" x2="21" y2="4" stroke={s.color} strokeWidth="3" strokeDasharray={s.lineStyle === "dotted" ? "1 3" : s.lineStyle === "dashed" ? "6 3" : s.lineStyle === "dashdot" ? "6 2 1 2" : undefined} strokeLinecap="round" /></svg>
                        ) : (
                          <span className="flex size-6 shrink-0 items-center justify-center rounded bg-white"><IconSvg shape={s.shape} color={s.color} size={18} /></span>
                        )}
                        <span className="flex-1">{s.name}</span>
                        {s.prefix && <span className="text-[10px] text-neutral-500">{s.prefix}</span>}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              {palette.length === 0 && <p className="text-xs text-neutral-500">Dieses Set ist leer.</p>}
            </div>
          </div>
        )}
        <div className="min-w-0 flex-1 space-y-3 self-start">
        <svg
          ref={svg}
          viewBox={`0 0 ${W} ${H}`}
          className={`block h-auto w-full touch-none rounded-xl border border-neutral-700 bg-neutral-100 print:border-black ${activeSym ? "cursor-crosshair" : ""}`}
          onClick={onCanvasClick}
          onDoubleClick={() => activeSym?.kind === "LINE" && finishLine()}
          onPointerMove={(e) => {
            const dr = drag.current;
            if (!dr) return;
            const [x, y] = pt(e);
            if (dr.group && dr.last) {
              const dx = x - dr.last[0];
              const dy = y - dr.last[1];
              dr.last = [x, y];
              change((d) => ({
                ...d,
                zones: (d.zones ?? []).map((z) => (z.group === dr.group ? { ...z, x: z.x + dx, y: z.y + dy } : z)),
                items: d.items.map((i) => (i.group === dr.group ? { ...i, x: i.x + dx, y: i.y + dy } : i)),
              }));
            } else change((d) => ({ ...d, items: d.items.map((i) => (i.id === dr.id ? { ...i, x: x - dr.dx, y: y - dr.dy } : i)) }));
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerLeave={() => (drag.current = null)}
        >
          <defs>
            <pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M 50 0 L 0 0 0 50" fill="none" stroke="#d4d4d4" strokeWidth="1" /></pattern>
            <pattern id="hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="10" stroke="#ef4444" strokeWidth="2" opacity="0.45" /></pattern>
          </defs>
          <rect width={W} height={H} fill="url(#grid)" />
          {data.bg && <image href={data.bg} width={W} height={H} preserveAspectRatio="xMidYMid meet" opacity={0.85} />}
          {zones.map((z) => (
            <g
              key={z.id}
              className={readOnly || activeSym ? "" : "cursor-move"}
              onPointerDown={(e) => {
                if (readOnly || activeSym) return;
                e.stopPropagation();
                setSel(z.id);
                drag.current = { id: z.id, dx: 0, dy: 0, group: z.group ?? z.id, last: pt(e) };
              }}
              onClick={(e) => !activeSym && e.stopPropagation()}
            >
              <rect x={z.x} y={z.y} width={z.w} height={z.h} fill={z.fill} stroke={sel === z.id && !readOnly ? "#f59e0b" : z.stroke} strokeWidth={sel === z.id && !readOnly ? 3 : 1.5} opacity={0.9} />
              {z.hatch && <rect x={z.x} y={z.y} width={z.w} height={z.h} fill="url(#hatch)" pointerEvents="none" />}
              {z.label && z.w > 30 && (
                <text x={z.x + z.w / 2} y={z.y + z.h / 2} textAnchor="middle" dominantBaseline="central" fontSize={z.w < 60 ? 10 : 13} fill="#1f2937" pointerEvents="none" transform={z.h > z.w * 1.5 ? `rotate(-90 ${z.x + z.w / 2} ${z.y + z.h / 2})` : undefined}>
                  {z.label}
                </text>
              )}
              {z.label && z.w <= 30 && <text x={z.x + z.w / 2} y={z.y - 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="#111" pointerEvents="none">{z.label}</text>}
            </g>
          ))}
          {shownLines.map((l) => (
            <g key={l.id} onClick={(e) => { if (!activeSym) { e.stopPropagation(); setSel(l.id); } }} className={activeSym ? "" : "cursor-pointer"}>
              <polyline points={l.points.map((p) => p.join(",")).join(" ")} fill="none" stroke="transparent" strokeWidth={16} />
              {sel === l.id && !readOnly && <polyline points={l.points.map((p) => p.join(",")).join(" ")} fill="none" stroke="#f59e0b" strokeWidth={11} strokeLinejoin="round" strokeLinecap="round" opacity={0.5} />}
              <polyline points={l.points.map((p) => p.join(",")).join(" ")} fill="none" stroke={l.color} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={DASH[l.style ?? "solid"]} />
              {l.label && <text x={l.points[0][0] + 8} y={l.points[0][1] - 8} fontSize={16} fill="#111" stroke="#fff" strokeWidth={4} paintOrder="stroke">{l.label}</text>}
            </g>
          ))}
          {draft.length > 0 && activeSym && <polyline points={draft.map((p) => p.join(",")).join(" ")} fill="none" stroke={activeSym.color} strokeWidth={5} strokeDasharray="8 6" />}
          {shownItems.map((i) => (
            <g
              key={i.id}
              transform={`translate(${i.x} ${i.y}) rotate(${i.rot})`}
              className={readOnly || activeSym ? "" : "cursor-move"}
              onPointerDown={(e) => {
                if (readOnly || activeSym) return;
                e.stopPropagation();
                const [x, y] = pt(e);
                drag.current = { id: i.id, dx: x - i.x, dy: y - i.y };
                setSel(i.id);
              }}
              onClick={(e) => !activeSym && e.stopPropagation()}
            >
              <rect x={-21} y={-21} width={42} height={42} rx={9} fill="#fff" stroke={i.color} strokeWidth={sel === i.id && !readOnly ? 5 : 3} />
              {i.shape ? <IconGlyph shape={i.shape} color={i.color} size={30} /> : <text textAnchor="middle" dominantBaseline="central" fontSize={22}>{i.icon}</text>}
              {i.label && (
                <g transform={`rotate(${-i.rot}) translate(0 34)`}>
                  <rect x={-(i.label.length * 5 + 8)} y={-10} width={i.label.length * 10 + 16} height={20} rx={10} fill={i.color} />
                  <text textAnchor="middle" dominantBaseline="central" fontSize={13} fontWeight={700} fill="#fff">{i.label}</text>
                </g>
              )}
            </g>
          ))}
          {data.scale && (
            <g transform={`translate(16 ${H - 22})`} pointerEvents="none">
              <rect x={-6} y={-16} width={data.scale * 10 + 60} height={30} rx={4} fill="#fff" opacity={0.85} />
              <line x1={0} y1={0} x2={data.scale * 10} y2={0} stroke="#111" strokeWidth={3} />
              <line x1={0} y1={-5} x2={0} y2={5} stroke="#111" strokeWidth={2} />
              <line x1={data.scale * 10} y1={-5} x2={data.scale * 10} y2={5} stroke="#111" strokeWidth={2} />
              <text x={data.scale * 10 + 8} y={0} dominantBaseline="central" fontSize={12} fill="#111">10 m</text>
            </g>
          )}
          {legendMode === "plan" && legend.length > 0 && (
            <g transform={`translate(${W - legendW - 12} ${H - legendH - 12})`} pointerEvents="none">
              <rect width={legendW} height={legendH} rx={8} fill="#fff" stroke="#9ca3af" opacity={0.95} />
              <text x={12} y={20} fontSize={13} fontWeight={700} fill="#111">Legende</text>
              {legend.map((u, n) => (
                <g key={n} transform={`translate(${12 + Math.floor(n / perCol) * 290} ${38 + (n % perCol) * 24})`}>
                  {u.line ? (
                    <line x1={0} y1={0} x2={26} y2={0} stroke={u.color} strokeWidth={4} strokeDasharray={u.style === "dotted" ? "1 5" : u.style === "dashed" ? "8 4" : u.style === "dashdot" ? "8 3 1 3" : undefined} strokeLinecap="round" />
                  ) : (
                    <g transform="translate(13 0)"><rect x={-10} y={-10} width={20} height={20} rx={4} fill="#fff" stroke={u.color} strokeWidth={1.5} />{u.shape && <IconGlyph shape={u.shape} color={u.color} size={16} />}</g>
                  )}
                  <text x={34} y={0} dominantBaseline="central" fontSize={11} fill="#111">
                    {u.name}
                    {u.line ? (data.scale ? ` · ≈ ${meters(u.length)} m` : ` · ${u.count}×`) : u.labels.length ? ` · ${u.labels.sort(byNum).join(", ")}`.slice(0, 40) : ` · ${u.count}×`}
                  </text>
                </g>
              ))}
            </g>
          )}
        </svg>
        {legendMode === "below" && legend.length > 0 && (
          <div className="rounded-xl border border-neutral-700 bg-white p-3 text-sm text-black">
            <div className="mb-2 font-semibold">Legende</div>
            <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
              {legend.map((u, n) => (
                <li key={n} className="flex items-center gap-2">
                  {u.line ? (
                    <svg width="26" height="8" className="shrink-0"><line x1="1" y1="4" x2="25" y2="4" stroke={u.color} strokeWidth="3" strokeDasharray={u.style === "dotted" ? "1 3" : u.style === "dashed" ? "6 3" : u.style === "dashdot" ? "6 2 1 2" : undefined} strokeLinecap="round" /></svg>
                  ) : (
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md border-2 bg-white" style={{ borderColor: u.color }}>{u.shape ? <IconSvg shape={u.shape} color={u.color} size={18} /> : u.icon}</span>
                  )}
                  <span>
                    {u.name} <span className="text-neutral-500">× {u.count}{u.line && data.scale ? ` · ≈ ${meters(u.length)} m` : ""}</span>
                    {u.labels.length > 0 && <span className="block text-xs text-neutral-500">{u.labels.sort(byNum).join(", ")}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        </div>
        <div className={`w-full space-y-3 lg:w-64 ${legendMode === "off" ? "" : "print:hidden"}`}>
          {!readOnly && (selItem || selLine || selZone) && (
            <div className="space-y-2 rounded-xl border border-neutral-700 p-3 text-sm print:hidden">
              <div className="font-semibold">{selZone ? "Fläche" : (selItem ?? selLine)!.name}</div>
              <label className="block"><span className="text-xs text-neutral-400">Beschriftung</span>
                <input
                  className="input"
                  value={(selItem ?? selLine ?? selZone)!.label}
                  onChange={(e) =>
                    change((d) => ({
                      ...d,
                      items: d.items.map((i) => (i.id === sel ? { ...i, label: e.target.value } : i)),
                      lines: d.lines.map((l) => (l.id === sel ? { ...l, label: e.target.value } : l)),
                      zones: (d.zones ?? []).map((z) => (z.id === sel ? { ...z, label: e.target.value } : z)),
                    }))
                  }
                />
              </label>
              {selLine && data.scale && <p className="text-xs text-neutral-400">Länge im Plan: ≈ {meters(lineLen(selLine.points))} m (plus Reserve für Kabelweg)</p>}
              {selZone && data.scale && <p className="text-xs text-neutral-400">{meters(selZone.w)} m × {meters(selZone.h)} m</p>}
              {selItem && (
                <label className="block"><span className="text-xs text-neutral-400">Drehung ({selItem.rot}°)</span>
                  <input type="range" min={-180} max={180} step={15} value={selItem.rot} className="w-full" onChange={(e) => change((d) => ({ ...d, items: d.items.map((i) => (i.id === sel ? { ...i, rot: Number(e.target.value) } : i)) }))} />
                </label>
              )}
              <div className="flex flex-wrap gap-3">
                <button type="button" className="text-red-400" onClick={() => { change((d) => ({ ...d, items: d.items.filter((i) => i.id !== sel), lines: d.lines.filter((l) => l.id !== sel), zones: (d.zones ?? []).filter((z) => z.id !== sel) })); setSel(null); }}>Entfernen</button>
                {selZone?.group && (
                  <button type="button" className="text-red-400" onClick={() => { const g = selZone.group; change((d) => ({ ...d, zones: (d.zones ?? []).filter((z) => z.group !== g), items: d.items.filter((i) => i.group !== g) })); setSel(null); }}>Ganze Bahn entfernen</button>
                )}
              </div>
              {selZone?.group && <p className="text-xs text-neutral-500">Ziehen verschiebt die ganze Bahn mit Sicherheitszonen.</p>}
            </div>
          )}
          <div className="rounded-xl border border-neutral-700 p-3 text-sm print:border-black print:text-black">
            <div className="mb-2 font-semibold">Legende</div>
            {used.size === 0 && <p className="text-neutral-500">Noch leer.</p>}
            <ul className="space-y-1">
              {[...used].map(([k, u]) => (
                <li key={k} className="flex items-center gap-2">
                  {u.line ? (
                    <svg width="22" height="8" className="shrink-0"><line x1="1" y1="4" x2="21" y2="4" stroke={u.color} strokeWidth="3" strokeDasharray={u.style === "dotted" ? "1 3" : u.style === "dashed" ? "6 3" : u.style === "dashdot" ? "6 2 1 2" : undefined} strokeLinecap="round" /></svg>
                  ) : (
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md border-2 bg-white" style={{ borderColor: u.color }}>{u.shape ? <IconSvg shape={u.shape} color={u.color} size={18} /> : u.icon}</span>
                  )}
                  <span>
                    {u.name}
                    <span className="text-neutral-500"> × {u.count}{u.line && data.scale ? ` · ≈ ${meters(u.length)} m` : ""}</span>
                    {u.labels.length > 0 && <span className="block text-xs text-neutral-400">{u.labels.sort(byNum).join(", ")}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
