"use client";

import { useState } from "react";

/** Einfacher Leitungstest gegen unseren Server: Ping, Download, Upload. Ergebnisse landen in den Formularfeldern. */
export function SpeedTest() {
  const [v, setV] = useState({ ping: "", down: "", up: "" });
  const [busy, setBusy] = useState("");
  const run = async () => {
    try {
      setBusy("Ping …");
      const pings: number[] = [];
      for (let i = 0; i < 3; i++) { const t = performance.now(); await fetch(`/api/speedtest?bytes=1024&r=${Math.random()}`, { cache: "no-store" }).then((r) => r.arrayBuffer()); pings.push(performance.now() - t); }
      const ping = Math.min(...pings);
      setBusy("Download …");
      let t = performance.now();
      const dn = await fetch(`/api/speedtest?bytes=8000000&r=${Math.random()}`, { cache: "no-store" }).then((r) => r.arrayBuffer());
      const down = (dn.byteLength * 8) / ((performance.now() - t) / 1000) / 1e6;
      setBusy("Upload …");
      const body = new Uint8Array(3_000_000);
      t = performance.now();
      await fetch("/api/speedtest", { method: "POST", body });
      const up = (body.byteLength * 8) / ((performance.now() - t) / 1000) / 1e6;
      setV({ ping: ping.toFixed(0), down: down.toFixed(1), up: up.toFixed(1) });
      setBusy("");
    } catch {
      setBusy("Test fehlgeschlagen – Werte bitte von Hand eintragen.");
    }
  };
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2 text-sm">
        <label>Upload Mbit/s<input name="uploadMbps" value={v.up} onChange={(e) => setV({ ...v, up: e.target.value })} className="input mt-1" inputMode="decimal" /></label>
        <label>Download Mbit/s<input name="downloadMbps" value={v.down} onChange={(e) => setV({ ...v, down: e.target.value })} className="input mt-1" inputMode="decimal" /></label>
        <label>Ping ms<input name="pingMs" value={v.ping} onChange={(e) => setV({ ...v, ping: e.target.value })} className="input mt-1" inputMode="decimal" /></label>
      </div>
      <button type="button" onClick={run} disabled={!!busy && !busy.startsWith("Test")} className="btn-ghost w-full !py-2 text-sm">{busy || "⚡ Leitung jetzt testen"}</button>
      <p className="text-xs text-neutral-500">Misst die Verbindung vom Handy/Laptop zu unserem Server. Für den echten Stream zählt vor allem der Upload (Faustregel: mindestens doppelte Stream-Bitrate).</p>
    </div>
  );
}
