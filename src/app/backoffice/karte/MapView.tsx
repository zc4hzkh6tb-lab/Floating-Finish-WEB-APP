"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";

export type MapPoint = {
  id: string;
  layer: "auftrag" | "anfrage" | "termin" | "team" | "personal";
  lat: number;
  lng: number;
  title: string;
  sub?: string;
  href?: string;
  color: string;
  series?: string[];
};

export const LAYERS: [MapPoint["layer"], string, string][] = [
  ["auftrag", "Aufträge", "#16a34a"],
  ["anfrage", "Anfragen & Angebote", "#f59e0b"],
  ["termin", "Serientermine ohne Auftrag", "#9ca3af"],
  ["team", "Team-Standorte", "#0ea5e9"],
  ["personal", "Personal (PLZ/Ort)", "#a855f7"],
];

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export default function MapView({ points, series }: { points: MapPoint[]; series: { code: string; color: string }[] }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const group = useRef<Leaflet.LayerGroup | null>(null);
  const L = useRef<typeof Leaflet | null>(null);
  const [ready, setReady] = useState(false);
  const [on, setOn] = useState<Set<string>>(new Set(LAYERS.map(([k]) => k)));
  const [ser, setSer] = useState<string>("");

  useEffect(() => {
    let alive = true;
    import("leaflet").then((mod) => {
      if (!alive || !el.current || map.current) return;
      L.current = mod;
      const m = mod.map(el.current, { scrollWheelZoom: true }).setView([51.2, 10.2], 6);
      mod.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap-Mitwirkende" }).addTo(m);
      map.current = m;
      group.current = mod.layerGroup().addTo(m);
      setReady(true);
    });
    return () => {
      alive = false;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  const shown = useMemo(() => points.filter((p) => on.has(p.layer) && (!ser || !p.series || p.series.includes(ser) || p.layer === "team" || p.layer === "personal")), [points, on, ser]);

  useEffect(() => {
    const mod = L.current;
    const g = group.current;
    if (!ready || !mod || !g || !map.current) return;
    g.clearLayers();
    for (const p of shown) {
      const square = p.layer === "team" || p.layer === "personal";
      const size = p.layer === "personal" ? 12 : p.layer === "team" ? 18 : 16;
      const html = `<div style="width:${size}px;height:${size}px;background:${p.color};border:2px solid #fff;border-radius:${square ? "4px" : "50%"};box-shadow:0 0 0 1px rgba(0,0,0,.5)"></div>`;
      const icon = mod.divIcon({ html, className: "", iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
      const pop = `<b>${esc(p.title)}</b>${p.sub ? `<br>${esc(p.sub)}` : ""}${p.href ? `<br><a href="${esc(p.href)}">öffnen →</a>` : ""}`;
      mod.marker([p.lat, p.lng], { icon, title: p.title }).bindPopup(pop).addTo(g);
    }
    if (shown.length) map.current.fitBounds(mod.latLngBounds(shown.map((p) => [p.lat, p.lng])), { padding: [40, 40], maxZoom: 9 });
  }, [shown, ready]);

  const toggle = (k: string) => setOn((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        {LAYERS.filter(([k]) => points.some((p) => p.layer === k)).map(([k, l, c]) => (
          <button key={k} type="button" onClick={() => toggle(k)} className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${on.has(k) ? "border-neutral-500 text-neutral-100" : "border-neutral-800 text-neutral-500 line-through"}`}>
            <span className={`inline-block size-2.5 ${k === "team" || k === "personal" ? "rounded-sm" : "rounded-full"}`} style={{ background: c }} />
            {l} <span className="opacity-60">{points.filter((p) => p.layer === k).length}</span>
          </button>
        ))}
        {series.length > 0 && <span className="ml-2 text-neutral-500">Serie:</span>}
        {series.length > 0 && <button type="button" onClick={() => setSer("")} className={`rounded px-2 py-1 ${!ser ? "bg-neutral-700" : "text-neutral-400"}`}>alle</button>}
        {series.map((s) => (
          <button key={s.code} type="button" onClick={() => setSer(ser === s.code ? "" : s.code)} className={`rounded px-2 py-1 font-bold ${ser === s.code ? "text-black" : "text-white opacity-60"}`} style={{ background: s.color }}>{s.code}</button>
        ))}
      </div>
      <div ref={el} className="h-[65vh] w-full overflow-hidden rounded-xl border border-neutral-700 bg-neutral-200" />
    </div>
  );
}
