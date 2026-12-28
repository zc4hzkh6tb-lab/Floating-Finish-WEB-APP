// PDF im neuen Tab zeigen, herunterladen oder drucken.
import { makePdf } from "./pdf";

export function savePdf(pdf: Blob, filename: string) {
  const url = URL.createObjectURL(pdf);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Zeigt das PDF im neuen Tab, mit Speichern-Link, damit der Dateiname erhalten bleibt. Ohne PDF: Wartehinweis. */
function show(tab: Window & { URL?: typeof URL }, filename: string, pdf?: Blob, print = false) {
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
  frame.title = filename;
  frame.style.cssText = "flex:1;border:0;width:100%";
  // Nicht jeder Browser lässt den Druckdialog so öffnen. Dann druckt man über die PDF-Anzeige.
  if (print) frame.onload = () => setTimeout(() => { try { frame.contentWindow?.focus(); frame.contentWindow?.print(); } catch { /* über die PDF-Anzeige drucken */ } }, 300);
  frame.src = url;
  doc.body.replaceChildren(bar, frame);
}

/** Muss direkt aus einem Klick aufgerufen werden, sonst greift der Popup-Blocker. */
export async function openPdf(filename: string, print = false) {
  const tab = window.open("", "_blank");
  if (tab) show(tab, filename);
  try {
    const pdf = await makePdf(print);
    if (tab && !tab.closed) show(tab, filename, pdf, print);
    else if (!tab) savePdf(pdf, filename); // Popup blockiert: herunterladen
  } catch (e) {
    tab?.close();
    throw e;
  }
}
