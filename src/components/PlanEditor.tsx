"use client";

import { useRef, useState } from "react";
import { IconGlyph, IconSvg, PLAN_ICONS } from "@/lib/planIcons";

export type Symbol = { id: string; name: string; icon: string; shape: string; prefix: string | null; color: string; kind: string };
type Item = { id: string; symbolId: string; name: string; icon?: string; shape?: string; prefix?: string | null; color: string; x: number; y: number; rot: number; label: string };

/** Nächste freie Nummer für ein Kürzel, z. B. K3, wenn K1 und K2 schon im Plan sind. */
function nextLabel(items: Item[], prefix: string | null) {
  if (!prefix) return "";
  const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\d+)$`, "i");
  const used = new Set(items.map((i) => i.label.match(re)?.[1]).filter(Boolean).map(Number));
  let n = 1;
  while (used.has(n)) n++;
  return `${prefix}${n}`;
}
type Line = { id: string; symbolId: string; name: string; color: string; points: [number, number][]; label: string };
export type PlanData = { bg?: string; items: Item[]; lines: Line[] };

const groupOf = (s: Symbol) => (s.kind === "LINE" ? "Kabel & Linien" : (PLAN_ICONS[s.shape]?.group ?? "Sonstiges"));
const W = 1000;
const H = 700;
const uid = () => Math.random().toString(36).slice(2, 10);

/** Zeicheneditor für Aufbaupläne: Symbole setzen, Kabelwege als Linien, Hintergrundbild (z. B. Luftbild). */
export default function PlanEditor({ symbols, initial, readOnly, onSave }: { symbols: Symbol[]; initial: PlanData; readOnly?: boolean; onSave?: (d: PlanData) => Promise<void> }) {
  const [data, setData] = useState<PlanData>({ ...initial, items: initial?.items ?? [], lines: initial?.lines ?? [] });
  const [tool, setTool] = useState<string | null>(null); // Symbol-ID oder null = Auswahl
  const [draft, setDraft] = useState<[number, number][]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved">("idle");
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  const activeSym = symbols.find((s) => s.id === tool);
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
      const ln: Line = { id: uid(), symbolId: activeSym.id, name: activeSym.name, color: activeSym.color, points: draft, label: "" };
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

  const selItem = data.items.find((i) => i.id === sel);
  const selLine = data.lines.find((l) => l.id === sel);
  const used = new Map<string, { name: string; icon?: string; shape?: string; color: string; line: boolean; labels: string[] }>();
  data.items.forEach((i) => {
    const u = used.get(i.symbolId) ?? { name: i.name, icon: i.icon, shape: i.shape, color: i.color, line: false, labels: [] };
    if (i.label) u.labels.push(i.label);
    used.set(i.symbolId, u);
  });
  data.lines.forEach((l) => used.set(l.symbolId, { name: l.name, color: l.color, line: true, labels: [] }));
  const byNum = (a: string, b: string) => a.localeCompare(b, "de", { numeric: true });

  return (
    <div className="space-y-3">
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-neutral-800 bg-neutral-900/60 p-2">
          <button type="button" onClick={() => { setTool(null); setDraft([]); }} className={`rounded-md px-3 py-1.5 text-sm ${tool === null ? "bg-amber-500 text-black" : "bg-neutral-800"}`}>↖ Auswählen</button>
          <label className="ml-auto cursor-pointer rounded-md bg-neutral-800 px-3 py-1.5 text-sm">Hintergrundbild<input type="file" accept="image/*" className="hidden" onChange={onBg} /></label>
          {data.bg && <button type="button" onClick={() => change((d) => ({ ...d, bg: undefined }))} className="rounded-md bg-neutral-800 px-3 py-1.5 text-sm">Bild entfernen</button>}
          {onSave && (
            <button type="button" className="btn-primary !py-1.5 text-sm" onClick={async () => { setSaving("saving"); await onSave(data); setSaving("saved"); }}>
              {saving === "saving" ? "Speichert …" : saving === "saved" ? "Gespeichert ✓" : "Speichern"}
            </button>
          )}
        </div>
      )}
      {activeSym?.kind === "LINE" && (
        <p className="text-sm text-amber-300">
          Linie „{activeSym.name}“: Punkte nacheinander anklicken.{" "}
          <button type="button" onClick={finishLine} className="underline">Linie fertig ({draft.length} Punkte)</button>
        </p>
      )}
      {activeSym && activeSym.kind !== "LINE" && <p className="text-sm text-amber-300">Klicke in den Plan, um „{activeSym.name}“ zu setzen.</p>}
      <div className="flex flex-col gap-3 lg:flex-row">
        {!readOnly && (
          <div className="flex max-h-[70vh] flex-row gap-3 overflow-auto lg:w-48 lg:flex-col">
            {[...new Set(symbols.map(groupOf))].map((g) => (
              <div key={g} className="min-w-40">
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{g}</div>
                <div className="space-y-1">
                  {symbols.filter((s) => groupOf(s) === g).map((s) => (
                    <button type="button" key={s.id} title={s.name} onClick={() => { setTool(s.id); setDraft([]); }} className={`flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-xs ${tool === s.id ? "bg-amber-500/20 ring-2 ring-amber-500" : "bg-neutral-800 hover:bg-neutral-700"}`}>
                      {s.kind === "LINE" ? <span className="inline-block h-1 w-5 shrink-0 rounded" style={{ background: s.color }} /> : <span className="flex size-6 shrink-0 items-center justify-center rounded bg-white"><IconSvg shape={s.shape} color={s.color} size={18} /></span>}
                      <span className="flex-1">{s.name}</span>
                      {s.prefix && <span className="text-[10px] text-neutral-500">{s.prefix}</span>}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        <svg
          ref={svg}
          viewBox={`0 0 ${W} ${H}`}
          className={`h-auto w-full flex-1 self-start touch-none rounded-xl border border-neutral-700 bg-neutral-100 ${activeSym ? "cursor-crosshair" : ""}`}
          onClick={onCanvasClick}
          onDoubleClick={() => activeSym?.kind === "LINE" && finishLine()}
          onPointerMove={(e) => {
            if (!drag.current) return;
            const [x, y] = pt(e);
            const { id, dx, dy } = drag.current;
            change((d) => ({ ...d, items: d.items.map((i) => (i.id === id ? { ...i, x: x - dx, y: y - dy } : i)) }));
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerLeave={() => (drag.current = null)}
        >
          <defs>
            <pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M 50 0 L 0 0 0 50" fill="none" stroke="#d4d4d4" strokeWidth="1" /></pattern>
          </defs>
          <rect width={W} height={H} fill="url(#grid)" />
          {data.bg && <image href={data.bg} width={W} height={H} preserveAspectRatio="xMidYMid meet" opacity={0.85} />}
          {data.lines.map((l) => (
            <g key={l.id} onClick={(e) => { if (!activeSym) { e.stopPropagation(); setSel(l.id); } }} className={activeSym ? "" : "cursor-pointer"}>
              <polyline points={l.points.map((p) => p.join(",")).join(" ")} fill="none" stroke="transparent" strokeWidth={16} />
              <polyline points={l.points.map((p) => p.join(",")).join(" ")} fill="none" stroke={l.color} strokeWidth={sel === l.id ? 7 : 5} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={sel === l.id ? "12 6" : undefined} />
              {l.label && <text x={l.points[0][0] + 8} y={l.points[0][1] - 8} fontSize={16} fill="#111" stroke="#fff" strokeWidth={4} paintOrder="stroke">{l.label}</text>}
            </g>
          ))}
          {draft.length > 0 && activeSym && <polyline points={draft.map((p) => p.join(",")).join(" ")} fill="none" stroke={activeSym.color} strokeWidth={5} strokeDasharray="8 6" />}
          {data.items.map((i) => (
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
        </svg>
        <div className="w-full space-y-3 lg:w-64">
          {!readOnly && (selItem || selLine) && (
            <div className="space-y-2 rounded-xl border border-neutral-700 p-3 text-sm">
              <div className="font-semibold">{(selItem ?? selLine)!.name}</div>
              <label className="block"><span className="text-xs text-neutral-400">Beschriftung</span>
                <input className="input" value={(selItem ?? selLine)!.label} onChange={(e) => change((d) => ({ ...d, items: d.items.map((i) => (i.id === sel ? { ...i, label: e.target.value } : i)), lines: d.lines.map((l) => (l.id === sel ? { ...l, label: e.target.value } : l)) }))} />
              </label>
              {selItem && (
                <label className="block"><span className="text-xs text-neutral-400">Drehung ({selItem.rot}°)</span>
                  <input type="range" min={-180} max={180} step={15} value={selItem.rot} className="w-full" onChange={(e) => change((d) => ({ ...d, items: d.items.map((i) => (i.id === sel ? { ...i, rot: Number(e.target.value) } : i)) }))} />
                </label>
              )}
              <button type="button" className="text-red-400" onClick={() => { change((d) => ({ ...d, items: d.items.filter((i) => i.id !== sel), lines: d.lines.filter((l) => l.id !== sel) })); setSel(null); }}>Entfernen</button>
            </div>
          )}
          <div className="rounded-xl border border-neutral-700 p-3 text-sm">
            <div className="mb-2 font-semibold">Legende</div>
            {used.size === 0 && <p className="text-neutral-500">Noch leer.</p>}
            <ul className="space-y-1">
              {[...used].map(([k, u]) => (
                <li key={k} className="flex items-center gap-2">
                  {u.line ? <span className="inline-block h-1 w-5 rounded" style={{ background: u.color }} /> : <span className="flex size-7 shrink-0 items-center justify-center rounded-md border-2 bg-white" style={{ borderColor: u.color }}>{u.shape ? <IconSvg shape={u.shape} color={u.color} size={18} /> : u.icon}</span>}
                  <span>
                    {u.name}
                    <span className="text-neutral-500"> × {u.line ? data.lines.filter((l) => l.symbolId === k).length : data.items.filter((i) => i.symbolId === k).length}</span>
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
