"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { imageUrl } from "@/lib/design";
import { MAX_EDGE, MAX_IMAGE, type SiteImageInfo } from "@/lib/siteImages";
import { fmtSize } from "@/lib/uploadLimits";

/* eslint-disable @next/next/no-img-element -- Bilder kommen fertig verkleinert aus der Datenbank */

type Library = { images: SiteImageInfo[]; setImages: React.Dispatch<React.SetStateAction<SiteImageInfo[]>>; canUpload: boolean; canDelete: boolean };
const LibraryContext = createContext<Library | null>(null);

export function ImageLibrary({ initial, canUpload, canDelete, children }: { initial: SiteImageInfo[]; canUpload: boolean; canDelete: boolean; children: React.ReactNode }) {
  const [images, setImages] = useState(initial);
  return <LibraryContext.Provider value={{ images, setImages, canUpload, canDelete }}>{children}</LibraryContext.Provider>;
}

const toBlob = (c: HTMLCanvasElement, type: string, q: number) => new Promise<Blob | null>((r) => c.toBlob(r, type, q));

/** Bild im Browser verkleinern. Durchsichtige Bilder (Logos) behalten ihre Durchsichtigkeit. */
async function shrink(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => { throw new Error("Das Format kann der Browser nicht lesen. Bitte JPG, PNG oder WebP nehmen."); });
    // SVG ohne feste Größe: groß genug zeichnen
    const w = img.naturalWidth || 800;
    const h = img.naturalHeight || 800;
    const isSvg = file.type === "image/svg+xml";
    for (let edge = MAX_EDGE; edge >= 600; edge = Math.round(edge * 0.75)) {
      const k = isSvg ? Math.min(edge, 1200) / Math.max(w, h) : Math.min(1, edge / Math.max(w, h));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(w * k));
      c.height = Math.max(1, Math.round(h * k));
      const g = c.getContext("2d")!;
      g.drawImage(img, 0, 0, c.width, c.height);
      let blob = await toBlob(c, "image/webp", 0.84);
      if (blob?.type !== "image/webp") {
        // Safari kann kein WebP schreiben: Fotos als JPG, durchsichtige Bilder als PNG
        const px = file.type === "image/jpeg" ? null : g.getImageData(0, 0, c.width, c.height).data;
        let clear = false;
        if (px) for (let i = 3; i < px.length; i += 4) if (px[i] < 250) { clear = true; break; }
        blob = await toBlob(c, clear ? "image/png" : "image/jpeg", 0.84);
      }
      if (blob && blob.size <= MAX_IMAGE) return { blob, w: c.width, h: c.height };
    }
    throw new Error("Das Bild ist zu groß.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Dialog({ lib, value, onPick, onClose }: { lib: Library; value: string; onPick: (id: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => ref.current?.showModal(), []);

  async function upload(files: File[]) {
    setError("");
    const added: SiteImageInfo[] = [];
    try {
      for (const [i, f] of files.entries()) {
        setBusy(`Bild ${i + 1} von ${files.length} wird hochgeladen …`);
        const { blob, w, h } = await shrink(f);
        const res = await fetch(`/api/gestaltung/bilder?${new URLSearchParams({ name: f.name, w: String(w), h: String(h) })}`, { method: "POST", body: blob });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error ?? "Hochladen fehlgeschlagen");
        added.push(json);
        lib.setImages((l) => [json, ...l]);
      }
      if (added.length === 1) onPick(added[0].id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Hochladen fehlgeschlagen");
    }
    setBusy("");
  }

  async function remove(id: string) {
    setError("");
    const res = await fetch(`/api/gestaltung/bilder/${id}`, { method: "DELETE" });
    if (res.ok) lib.setImages((l) => l.filter((x) => x.id !== id));
    else setError((await res.json().catch(() => ({}))).error ?? "Löschen fehlgeschlagen");
  }

  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} className="m-auto max-h-[85vh] w-[min(56rem,94vw)] overflow-auto rounded-xl border border-neutral-700 bg-neutral-950 p-0 text-neutral-100 backdrop:bg-black/70">
      <div className="space-y-4 p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Bild wählen</h2>
          <button type="button" onClick={onClose} className="btn-ghost">Schließen</button>
        </div>
        {lib.canUpload && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className={`btn-primary cursor-pointer !px-4 !py-2 ${busy ? "pointer-events-none opacity-50" : ""}`}>
              Bilder hochladen
              <input type="file" accept="image/*" multiple disabled={!!busy} className="sr-only" onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; if (l.length) void upload(l); }} />
            </label>
            <span className="text-neutral-400" aria-live="polite">{busy || "Große Fotos werden automatisch verkleinert."}</span>
          </div>
        )}
        {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
        {!lib.images.length && <p className="py-8 text-center text-neutral-400">Noch keine Bilder hochgeladen.</p>}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {lib.images.map((i) => (
            <div key={i.id} className={`overflow-hidden rounded-lg border ${i.id === value ? "border-amber-500" : "border-neutral-700"}`}>
              <button type="button" onClick={() => onPick(i.id)} title={i.name} className="block w-full bg-neutral-700 hover:opacity-80"><img src={imageUrl(i.id)} alt={i.name} loading="lazy" className="h-28 w-full object-contain" /></button>
              <div className="flex items-center justify-between gap-2 px-2 py-1 text-xs text-neutral-400"><span className="truncate">{i.name}</span><span className="shrink-0">{fmtSize(i.size)}</span></div>
              {lib.canDelete && i.id !== value && <button type="button" onClick={() => void remove(i.id)} className="px-2 pb-2 text-xs text-red-400 hover:underline">Löschen</button>}
            </div>
          ))}
        </div>
      </div>
    </dialog>
  );
}

/** Feld für ein Bild: Vorschau, Auswahl aus der Bibliothek, Hochladen, Entfernen. Braucht <ImageLibrary> weiter außen. */
export function ImagePicker({ value, onChange, label }: { value: string; onChange: (id: string) => void; label: string }) {
  const lib = useContext(LibraryContext)!;
  const [open, setOpen] = useState(false);
  return (
    <div>
      <span className="mb-1 block text-xs text-neutral-400">{label}</span>
      <div className="flex items-center gap-3">
        {value && <img src={imageUrl(value)} alt="" className="h-14 w-20 rounded bg-neutral-700 object-contain" />}
        <button type="button" onClick={() => setOpen(true)} className="btn-ghost !px-3 !py-1.5">{value ? "Ändern" : "Bild wählen"}</button>
        {value && <button type="button" onClick={() => onChange("")} className="text-xs text-red-400 hover:underline">Entfernen</button>}
      </div>
      {open && <Dialog lib={lib} value={value} onClose={() => setOpen(false)} onPick={(id) => { onChange(id); setOpen(false); }} />}
    </div>
  );
}
