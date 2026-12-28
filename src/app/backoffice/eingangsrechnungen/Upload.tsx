"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MAX_PURCHASE_FILE } from "@/lib/purchases";

type Item = { name: string; state: string; id?: string; bad?: boolean };

/** Fotos vor dem Hochladen verkleinern, die Schrift bleibt lesbar. */
async function shrink(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) return file;
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) return file;
  const k = Math.min(1, 2200 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob((b) => ok(b ?? file), "image/jpeg", 0.85));
}

export function Upload() {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);

  async function send(files: File[]) {
    if (!files.length || busy) return;
    setBusy(true);
    setItems(files.map((f) => ({ name: f.name, state: "wartet" })));
    const set = (i: number, p: Partial<Item>) => setItems((l) => l.map((x, k) => (k === i ? { ...x, ...p } : x)));
    let open = "";
    for (const [i, f] of files.entries()) {
      set(i, { state: "wird gelesen …" });
      try {
        const body = await shrink(f);
        if (body.size > MAX_PURCHASE_FILE) throw new Error("größer als 15 MB");
        const res = await fetch(`/api/eingangsrechnungen?name=${encodeURIComponent(f.name)}`, { method: "POST", body, headers: { "Content-Type": "application/octet-stream" } });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error ?? "Hochladen fehlgeschlagen");
        set(i, { state: json.known ? "ist schon erfasst" : "✓ gelesen", id: json.id });
        if (!json.known) open = json.id;
      } catch (e) {
        set(i, { state: e instanceof Error ? e.message : "Fehler", bad: true });
      }
    }
    setBusy(false);
    if (files.length === 1 && open) router.push(`/backoffice/eingangsrechnungen/${open}`);
    else router.refresh();
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); void send([...e.dataTransfer.files]); }}
      className={`rounded-xl border border-dashed p-4 ${over ? "border-amber-500 bg-amber-500/10" : "border-neutral-600"}`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <label className={`btn-primary cursor-pointer !py-2 text-sm ${busy ? "pointer-events-none opacity-50" : ""}`}>
          Rechnungen hochladen
          <input type="file" multiple disabled={busy} accept=".pdf,.xml,image/*" className="sr-only" onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; void send(l); }} />
        </label>
        <span className="text-sm text-neutral-400">PDF, E-Rechnung (XML) oder Foto, auch mehrere. Am Rechner einfach hierher ziehen.</span>
      </div>
      {items.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm" aria-live="polite">
          {items.map((i, k) => (
            <li key={k} className="flex justify-between gap-3">
              {i.id ? <a href={`/backoffice/eingangsrechnungen/${i.id}`} className="min-w-0 truncate text-amber-400">{i.name}</a> : <span className="min-w-0 truncate">{i.name}</span>}
              <span className={`shrink-0 ${i.bad ? "text-red-400" : "text-neutral-400"}`}>{i.state}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
