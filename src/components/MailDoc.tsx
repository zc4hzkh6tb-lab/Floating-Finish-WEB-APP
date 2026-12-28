"use client";

import { useState } from "react";
import { makePdf } from "@/lib/pdf";
import { sendDocMail } from "@/app/backoffice/mail-actions";

export type MailDefaults = { bookingId: string | null; to: string; subject: string; body: string; filename: string; offerId?: string };

function save(pdf: Blob, filename: string) {
  const url = URL.createObjectURL(pdf);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Zeigt das PDF im neuen Tab, mit Speichern-Link, damit der Dateiname erhalten bleibt. Ohne PDF: Wartehinweis. */
function showInTab(tab: Window & { URL?: typeof URL }, filename: string, pdf?: Blob) {
  const doc = tab.document;
  doc.title = filename;
  doc.body.style.cssText = "margin:0;height:100vh;display:flex;flex-direction:column;font:14px system-ui;background:#fff;color:#000";
  if (!pdf) {
    doc.body.textContent = "PDF wird erstellt …";
    return;
  }
  // Adresse im neuen Tab anlegen, damit das PDF auch nach dem Schließen des Backoffice-Tabs bleibt
  const url = (tab.URL ?? URL).createObjectURL(pdf);
  const bar = doc.createElement("div");
  bar.style.cssText = "display:flex;justify-content:space-between;gap:12px;padding:8px 16px;border-bottom:1px solid #ccc";
  const name = doc.createElement("span");
  name.textContent = filename;
  const link = doc.createElement("a");
  link.href = url; link.download = filename; link.textContent = "Herunterladen";
  bar.append(name, link);
  const frame = doc.createElement("iframe");
  frame.src = url; frame.title = filename;
  frame.style.cssText = "flex:1;border:0;width:100%";
  doc.body.replaceChildren(bar, frame);
}

/** Dokument als PDF im neuen Tab öffnen, auch auf Kundenseiten. */
export function PdfButton({ filename, label = "PDF öffnen ↗", className = "rounded border border-neutral-400 px-3 py-1.5 text-sm" }: { filename: string; label?: string; className?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function openPdf() {
    // Tab sofort beim Klick öffnen, sonst greift der Popup-Blocker
    const tab = window.open("", "_blank");
    setBusy(true); setError("");
    if (tab) showInTab(tab, filename);
    try {
      const pdf = await makePdf();
      if (tab && !tab.closed) showInTab(tab, filename, pdf);
      else if (!tab) save(pdf, filename); // Popup blockiert: herunterladen wie bisher
    } catch (e) {
      tab?.close();
      setError(e instanceof Error ? e.message : "PDF fehlgeschlagen");
    }
    setBusy(false);
  }
  return (
    <>
      <button type="button" onClick={openPdf} disabled={busy} className={className}>{busy ? "PDF wird erstellt …" : label}</button>
      {error && <span className="text-sm text-red-600">{error}</span>}
    </>
  );
}

/** start: Fenster ist gleich offen, wenn man über „An den Kunden schicken“ kommt. */
export function MailDoc({ d, start = false }: { d: MailDefaults; start?: boolean }) {
  const [open, setOpen] = useState(start);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [attach, setAttach] = useState(true);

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
      <PdfButton filename={d.filename} />
      <button type="button" onClick={() => { setOpen(true); setMsg(null); }} className="rounded border border-neutral-400 px-3 py-1.5 text-sm">✉ Per E-Mail</button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden" onClick={() => !busy && setOpen(false)}>
          <form onSubmit={send} onClick={(e) => e.stopPropagation()} className="w-full max-w-lg space-y-2 rounded-lg bg-white p-4 text-left text-sm text-black shadow-xl">
            <h2 className="text-lg font-bold">Per E-Mail senden</h2>
            <input type="hidden" name="bookingId" value={d.bookingId ?? ""} />
            {d.offerId && <input type="hidden" name="offerId" value={d.offerId} />}
            <input type="hidden" name="filename" value={d.filename} />
            <label className="block">An<input name="to" defaultValue={d.to} required className={inp} placeholder="kunde@example.com" /></label>
            <label className="block">CC (optional)<input name="cc" className={inp} /></label>
            <label className="block">Betreff<input name="subject" defaultValue={d.subject} required className={inp} /></label>
            <label className="block">Text<textarea name="body" rows={6} defaultValue={d.body} className={inp} /></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={attach} onChange={(e) => setAttach(e.target.checked)} /> {d.filename} anhängen</label>
            <p className="text-xs text-neutral-500">Die Signatur aus den Einstellungen wird automatisch angehängt. {d.offerId ? "Die Knöpfe zur Bestätigung und zum Kundenportal kommen automatisch dazu." : d.bookingId && "Geht die Mail nur an die Adressen des Kunden, kommt der Link zum Kundenportal dazu."}</p>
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
