"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CHUNK, fmtSize, MAX_FILE } from "@/lib/uploadLimits";

type Item = { key: number; name: string; size: number; sent: number; state: "wartet" | "läuft" | "fertig" | "fehler" | "abgebrochen"; error?: string };
class Stop extends Error {}

/** Dateien in Stücken hochladen, mit Fortschritt. Kurze Verbindungsabbrüche werden automatisch wiederholt. */
export function FileUpload({ token, bookingId, light }: { token?: string; bookingId?: string; light?: boolean }) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const cancel = useRef<AbortController | null>(null);
  const nextKey = useRef(0);

  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const patch = (key: number, p: Partial<Item>) => setItems((l) => l.map((x) => (x.key === key ? { ...x, ...p } : x)));

  async function sendFile(file: File, key: number, signal: AbortSignal) {
    if (file.size > MAX_FILE) throw new Error(`größer als ${fmtSize(MAX_FILE)}`);
    if (!file.size) throw new Error("Datei ist leer");
    const start = await fetch("/api/upload", { method: "POST", signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, bookingId, name: file.name, size: file.size, mime: file.type }) });
    const created = await start.json();
    if (!start.ok) throw new Error(created.error ?? "Hochladen fehlgeschlagen");
    const headers: Record<string, string> = token ? { "x-portal-token": token } : {};
    const url = `/api/upload/${created.id}`;
    try {
      let offset = 0;
      let tries = 0;
      while (offset < file.size) {
        let problem = "Verbindung unterbrochen";
        try {
          const res = await fetch(`${url}?offset=${offset}`, { method: "PUT", signal, headers, body: file.slice(offset, offset + CHUNK) });
          const json = await res.json().catch(() => ({}));
          if (res.ok || (res.status === 409 && typeof json.received === "number" && json.received !== offset)) {
            offset = json.received;
            tries = 0;
            patch(key, { sent: offset });
            continue;
          }
          if (json.error) problem = json.error;
          if (res.status === 403 || res.status === 400) throw new Stop(problem);
        } catch (e) {
          if (signal.aborted || e instanceof Stop) throw e;
        }
        if (++tries > 6) throw new Error(problem);
        await new Promise((r) => setTimeout(r, 1000 * 2 ** (tries - 1)));
        if (signal.aborted) throw new Error("abgebrochen");
      }
    } catch (e) {
      fetch(url, { method: "DELETE", headers }).catch(() => null);
      throw e;
    }
  }

  async function start(files: File[]) {
    if (!files.length || busy) return;
    const ctrl = new AbortController();
    cancel.current = ctrl;
    const queue = files.map((file) => ({ file, key: nextKey.current++ }));
    setItems(queue.map(({ file, key }) => ({ key, name: file.name, size: file.size, sent: 0, state: "wartet" })));
    setBusy(true);
    for (const { file, key } of queue) {
      if (ctrl.signal.aborted) { patch(key, { state: "abgebrochen" }); continue; }
      patch(key, { state: "läuft" });
      try {
        await sendFile(file, key, ctrl.signal);
        patch(key, { state: "fertig", sent: file.size });
      } catch (e) {
        patch(key, ctrl.signal.aborted ? { state: "abgebrochen" } : { state: "fehler", error: e instanceof Error ? e.message : "Fehler" });
      }
    }
    setBusy(false);
    router.refresh();
  }

  const muted = light ? "text-neutral-500" : "text-neutral-400";
  return (
    <div className="mt-3 space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <label className={`cursor-pointer rounded px-3 py-1.5 font-medium ${light ? "bg-neutral-900 text-white" : "border border-neutral-700 hover:border-neutral-500"} ${busy ? "pointer-events-none opacity-50" : ""}`}>
          Dateien auswählen und hochladen
          <input type="file" multiple disabled={busy} className="sr-only" onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; void start(l); }} />
        </label>
        <span className={`text-xs ${muted}`}>auch Videos, bis {fmtSize(MAX_FILE)} je Datei</span>
        {busy && <button type="button" onClick={() => cancel.current?.abort()} className={light ? "text-red-700 underline" : "text-red-400 underline"}>Abbrechen</button>}
      </div>
      {items.length > 0 && (
        <ul className="space-y-2" aria-live="polite">
          {items.map((i) => (
            <li key={i.key}>
              <div className="flex justify-between gap-2 text-xs">
                <span className="truncate">{i.name}</span>
                <span className={`shrink-0 ${i.state === "fehler" ? (light ? "text-red-700" : "text-red-400") : i.state === "fertig" ? (light ? "text-green-700" : "text-emerald-400") : muted}`}>
                  {i.state === "läuft" ? `${Math.floor((i.sent / i.size) * 100)} % von ${fmtSize(i.size)}` : i.state === "fertig" ? "✓ angekommen" : i.state === "fehler" ? `nicht übernommen: ${i.error}` : i.state}
                </span>
              </div>
              {i.state === "läuft" && <div className={`mt-1 h-1.5 overflow-hidden rounded ${light ? "bg-neutral-200" : "bg-neutral-800"}`}><div className="h-full bg-amber-500 transition-[width]" style={{ width: `${(i.sent / i.size) * 100}%` }} /></div>}
            </li>
          ))}
        </ul>
      )}
      {busy && <p className={`text-xs ${muted}`}>Bitte die Seite offen lassen, bis alles angekommen ist.</p>}
    </div>
  );
}
