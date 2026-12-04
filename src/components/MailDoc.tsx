"use client";

import { useState } from "react";
import { sendDocMail } from "@/app/backoffice/mail-actions";

export type MailDefaults = { bookingId: string | null; to: string; subject: string; body: string; filename: string };

function blank(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const px = ctx.getImageData(0, 0, w, h).data;
  for (let i = 0; i < px.length; i += 4) if (px[i] < 235 || px[i + 1] < 235 || px[i + 2] < 235) return false;
  return true;
}

/** Erzeugt aus dem Dokument (Element mit data-doc-sheet) ein A4-PDF – Steuerelemente (print:hidden) werden ausgelassen. */
async function makePdf(): Promise<Blob> {
  const el = document.querySelector<HTMLElement>("[data-doc-sheet]");
  if (!el) throw new Error("Dokument nicht gefunden");
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);
  const canvas = await html2canvas(el, { scale: 2, backgroundColor: "#ffffff", useCORS: true, ignoreElements: (n) => n.classList?.contains("print:hidden") ?? false,
    // Bildschirm-Mindesthöhe weglassen, damit keine leere Folgeseite entsteht
    onclone: (doc) => { const c = doc.querySelector<HTMLElement>("[data-doc-sheet]"); if (c) c.style.minHeight = "0"; },
  });
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const pageH = Math.floor((canvas.width * 297) / 210);
  for (let y = 0, i = 0; y < canvas.height; y += pageH, i++) {
    const part = document.createElement("canvas");
    part.width = canvas.width;
    part.height = Math.min(pageH, canvas.height - y);
    const ctx = part.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, part.width, part.height);
    ctx.drawImage(canvas, 0, y, canvas.width, part.height, 0, 0, canvas.width, part.height);
    if (i > 0 && blank(ctx, part.width, part.height)) break; // leerer Rest → keine Extraseite
    if (i > 0) pdf.addPage();
    pdf.addImage(part.toDataURL("image/jpeg", 0.85), "JPEG", 0, 0, 210, (part.height * 210) / canvas.width);
  }
  return pdf.output("blob");
}

export function MailDoc({ d }: { d: MailDefaults }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [attach, setAttach] = useState(true);

  async function download() {
    setBusy(true);
    try {
      const url = URL.createObjectURL(await makePdf());
      const a = document.createElement("a");
      a.href = url; a.download = d.filename; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "PDF fehlgeschlagen" }); }
    setBusy(false);
  }

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const f = new FormData(e.currentTarget);
    try {
      if (attach) f.set("pdf", new File([await makePdf()], d.filename, { type: "application/pdf" }));
      const r = await sendDocMail(f);
      setMsg(r.ok ? { ok: true, text: "E-Mail gesendet und im Verlauf vermerkt." } : { ok: false, text: r.error ?? "Fehler" });
      if (r.ok) setTimeout(() => setOpen(false), 1500);
    } catch (err) { setMsg({ ok: false, text: err instanceof Error ? err.message : "Fehler" }); }
    setBusy(false);
  }

  const inp = "mt-1 w-full rounded border border-neutral-400 px-2 py-1.5 text-sm";
  return (
    <>
      <button type="button" onClick={download} disabled={busy} className="rounded border border-neutral-400 px-3 py-1.5 text-sm">{busy && !open ? "PDF wird erstellt …" : "⤓ PDF"}</button>
      <button type="button" onClick={() => { setOpen(true); setMsg(null); }} className="rounded border border-neutral-400 px-3 py-1.5 text-sm">✉ Per E-Mail</button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden" onClick={() => !busy && setOpen(false)}>
          <form onSubmit={send} onClick={(e) => e.stopPropagation()} className="w-full max-w-lg space-y-2 rounded-lg bg-white p-4 text-left text-sm text-black shadow-xl">
            <h2 className="text-lg font-bold">Per E-Mail senden</h2>
            <input type="hidden" name="bookingId" value={d.bookingId ?? ""} />
            <input type="hidden" name="filename" value={d.filename} />
            <label className="block">An<input name="to" defaultValue={d.to} required className={inp} placeholder="kunde@example.com" /></label>
            <label className="block">CC (optional)<input name="cc" className={inp} /></label>
            <label className="block">Betreff<input name="subject" defaultValue={d.subject} required className={inp} /></label>
            <label className="block">Text<textarea name="body" rows={6} defaultValue={d.body} className={inp} /></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={attach} onChange={(e) => setAttach(e.target.checked)} /> {d.filename} anhängen</label>
            <p className="text-xs text-neutral-500">Die Signatur aus den Einstellungen wird automatisch angehängt.</p>
            {msg && <p className={msg.ok ? "text-green-700" : "text-red-600"}>{msg.text}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setOpen(false)} disabled={busy} className="rounded border border-neutral-400 px-3 py-1.5">Abbrechen</button>
              <button disabled={busy} className="rounded bg-black px-3 py-1.5 font-medium text-white">{busy ? "Wird gesendet …" : "Senden"}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
