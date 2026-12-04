"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { ScanStatus } from "@/lib/scan";
import { scanCode, undoLastScan } from "@/app/scan-actions";

type Controls = { stop: () => void };

/**
 * Packen und Rückgabe per Scan: Kamera (QR/Barcode), Handscanner (tippt wie eine Tastatur + Enter) oder Eingabe von Hand.
 */
export function Scanner({ bookingId, initial, light = false }: { bookingId: string; initial: ScanStatus; light?: boolean }) {
  const [status, setStatus] = useState(initial);
  const [dir, setDir] = useState<"OUT" | "IN">("OUT");
  const [damaged, setDamaged] = useState(false);
  const [qty, setQty] = useState(1);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [cam, setCam] = useState(false);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const controls = useRef<Controls | null>(null);
  const lastCode = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const state = useRef({ dir, damaged, qty });
  state.current = { dir, damaged, qty };

  const feedback = (ok: boolean) => {
    try {
      navigator.vibrate?.(ok ? 60 : [80, 60, 80]);
      const ctx = new AudioContext();
      const o = ctx.createOscillator();
      o.frequency.value = ok ? 1200 : 300;
      o.connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + (ok ? 0.08 : 0.25));
    } catch {}
  };

  const submit = (code: string) => {
    const c = code.trim();
    if (!c) return;
    // Kamera liefert denselben Code mehrfach hintereinander
    const now = Date.now();
    if (lastCode.current.code === c && now - lastCode.current.at < 2500) return;
    lastCode.current = { code: c, at: now };
    const { dir: d, damaged: dm, qty: q } = state.current;
    start(async () => {
      try {
        const r = await scanCode(bookingId, c, d, dm, q);
        setStatus(r.status);
        setMsg({ ok: r.ok, text: r.msg });
        feedback(r.ok);
        if (r.ok) { setQty(1); setDamaged(false); }
      } catch (e) {
        setMsg({ ok: false, text: e instanceof Error ? e.message : "Fehler beim Scannen" });
        feedback(false);
      }
    });
  };

  useEffect(() => {
    if (!cam) return;
    let cancelled = false;
    (async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const reader = new BrowserMultiFormatReader();
        const c = await reader.decodeFromConstraints({ video: { facingMode: "environment" } }, video.current!, (res) => { if (res) submit(res.getText()); });
        if (cancelled) c.stop();
        else controls.current = c;
      } catch {
        setMsg({ ok: false, text: "Kamera nicht verfügbar. Bitte Zugriff erlauben oder Code eintippen." });
        setCam(false);
      }
    })();
    return () => { cancelled = true; controls.current?.stop(); controls.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cam]);

  const rows = [...status.rows, ...status.extra];
  const open = rows.filter((r) => (dir === "OUT" ? r.out < r.need : r.back < r.out));
  const done = rows.length - open.length;
  const box = light ? "rounded-xl border border-neutral-300 bg-white p-3" : "rounded-xl border border-neutral-800 bg-neutral-900 p-3";

  return (
    <div className="space-y-3">
      <div className={`${box} space-y-3`}>
        <div className="flex gap-2">
          {(["OUT", "IN"] as const).map((d) => (
            <button key={d} type="button" onClick={() => setDir(d)} className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${dir === d ? "bg-amber-500 text-black" : "border border-neutral-600"}`}>
              {d === "OUT" ? "📦 Packen (raus)" : "↩ Rückgabe (rein)"}
            </button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); submit(input.current?.value ?? ""); if (input.current) input.current.value = ""; }} className="flex gap-2">
          <input ref={input} autoFocus placeholder="Code scannen oder eintippen …" className="input flex-1" enterKeyHint="go" />
          <input type="number" min={1} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))} className="input !w-16" title="Menge bei Mengenartikeln (z. B. 10 Kabel)" />
          <button className="btn-primary" disabled={pending}>OK</button>
        </form>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <button type="button" onClick={() => setCam((c) => !c)} className="btn-ghost !py-1.5">{cam ? "Kamera aus" : "📷 Kamera"}</button>
          {dir === "IN" && <label className="flex items-center gap-1.5"><input type="checkbox" checked={damaged} onChange={(e) => setDamaged(e.target.checked)} className="size-4 accent-red-500" />nächster Scan ist beschädigt</label>}
          <button type="button" onClick={() => start(async () => { const r = await undoLastScan(bookingId); setStatus(r.status); setMsg({ ok: r.ok, text: r.msg }); })} className="ml-auto text-xs text-neutral-400 underline">letzten Scan zurücknehmen</button>
        </div>
        {cam && <video ref={video} className="aspect-video w-full rounded-lg bg-black object-cover" muted playsInline />}
        {msg && <div className={`rounded-lg px-3 py-2 text-sm font-semibold ${msg.ok ? "bg-emerald-600/20 text-emerald-400" : "bg-red-600/20 text-red-400"}`}>{msg.text}</div>}
      </div>

      <div className={box}>
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-semibold">{dir === "OUT" ? "Packstand" : "Rückgabe"}</span>
          <span className={open.length ? "text-amber-400" : "text-emerald-400"}>{done} / {rows.length} vollständig{open.length ? ` · ${open.length} offen` : " ✓"}</span>
        </div>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-neutral-500">
            <tr><th className="py-1">Artikel</th><th className="text-right">Soll</th><th className="text-right">raus</th><th className="text-right">zurück</th></tr>
          </thead>
          <tbody>
            {[...open, ...rows.filter((r) => !open.includes(r))].map((r) => {
              const ok = dir === "OUT" ? r.out >= r.need : r.back >= r.out;
              return (
                <tr key={r.articleId} className="border-t border-neutral-800/60 align-top">
                  <td className="py-1.5">
                    <span className={ok ? "text-neutral-500" : ""}>{ok ? "✓ " : ""}{r.name}</span>
                    {r.rentIn && <span className="ml-1 text-[10px] text-sky-400">Zumiete</span>}
                    {r.need === 0 && <span className="ml-1 text-[10px] text-amber-400">nicht in den Positionen</span>}
                    {r.damaged > 0 && <span className="ml-1 text-[10px] text-red-400">{r.damaged} beschädigt</span>}
                    {dir === "IN" && r.unitsOut.length > 0 && <div className="text-[11px] text-amber-400">fehlt noch: {r.unitsOut.join(", ")}</div>}
                  </td>
                  <td className="text-right">{r.need.toLocaleString("de-DE")}</td>
                  <td className={`text-right ${r.out > r.need ? "text-amber-400" : ""}`}>{r.out.toLocaleString("de-DE")}</td>
                  <td className="text-right">{r.back.toLocaleString("de-DE")}</td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={4} className="py-4 text-center text-neutral-500">Keine Artikel in den Positionen.</td></tr>}
          </tbody>
        </table>
      </div>
      {status.last.length > 0 && (
        <div className={`${box} text-xs`}>
          <div className="mb-1 font-semibold">Letzte Scans</div>
          {status.last.map((l, i) => (
            <div key={i} className="flex justify-between gap-2 py-0.5 text-neutral-400">
              <span>{l.direction === "OUT" ? "📦" : "↩"} {l.text}</span>
              <span className="shrink-0">{new Date(l.at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} · {l.by}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
