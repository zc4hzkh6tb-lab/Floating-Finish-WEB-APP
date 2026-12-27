// PDF im Browser aus der Druckansicht erzeugen (kein Server-Chrome nötig).
import type { jsPDF as Pdf } from "jspdf";

function blank(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const px = ctx.getImageData(0, 0, w, h).data;
  for (let i = 0; i < px.length; i += 4) if (px[i] < 235 || px[i + 1] < 235 || px[i + 2] < 235) return false;
  return true;
}
const skip = (n: Element) => n.classList?.contains("print:hidden") ?? false;

/** Erzeugt aus dem Dokument (Element mit data-doc-sheet) ein A4-PDF – Steuerelemente (print:hidden) werden ausgelassen. */
export async function makePdf(): Promise<Blob> {
  const el = document.querySelector<HTMLElement>("[data-doc-sheet]");
  if (!el) throw new Error("Dokument nicht gefunden");
  const pages = [...el.querySelectorAll<HTMLElement>("[data-doc-page]")];
  return pages.length ? paged(el, pages) : flat(el);
}

async function flat(el: HTMLElement): Promise<Blob> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);
  const canvas = await html2canvas(el, { scale: 2, backgroundColor: "#ffffff", useCORS: true, ignoreElements: skip,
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

const W = 794; // A4-Breite in CSS-Pixeln
const H = 1123;
const TOP = 40; // Rand oben auf Folgeseiten
const BOTTOM = 56; // Platz für die Fußzeile
const MM = 210 / W;
type Box = { top: number; bottom: number };
type Anchor = { x: number; y: number; w: number; h: number; href: string };

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((ok) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => ok(img);
    img.onerror = () => ok(null);
    img.src = src;
  });
}

/** Seitenende so wählen, dass keine Tabellenzeile, kein Absatz und kein Bild zerschnitten wird. */
export function pageCut(start: number, limit: number, total: number, boxes: Box[]) {
  if (limit >= total) return total;
  let y = limit;
  for (let again = true; again; ) {
    again = false;
    for (const b of boxes) if (b.top < y && b.bottom > y && b.top > start) { y = b.top; again = true; }
  }
  return y > start + 80 ? y : limit;
}

/** Mappe: Jeder Teil (data-doc-page) beginnt auf einer neuen Seite, Links bleiben im PDF anklickbar. */
async function paged(root: HTMLElement, parts: HTMLElement[]): Promise<Blob> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);
  const paper = root.dataset.letterhead ? await loadImage(root.dataset.letterhead) : null;
  const pdf: Pdf = new jsPDF({ unit: "mm", format: "a4" });
  const found: (Anchor & { page: number })[] = [];
  const firstPage = new Map<string, number>();
  let page = 0;
  for (const [n, el] of parts.entries()) {
    let boxes: Box[] = [];
    let anchors: Anchor[] = [];
    const canvas = await html2canvas(el, {
      scale: 2, backgroundColor: null, useCORS: true, ignoreElements: skip, windowWidth: 1100,
      onclone: (doc) => {
        const c = doc.querySelectorAll<HTMLElement>("[data-doc-page]")[n];
        c.style.width = `${W}px`;
        c.style.background = "transparent";
        c.querySelectorAll<HTMLElement>("[data-pdf-only]").forEach((x) => x.style.setProperty("display", "block", "important"));
        const o = c.getBoundingClientRect();
        const rel = (x: Element) => { const r = x.getBoundingClientRect(); return { top: r.top - o.top, bottom: r.bottom - o.top, x: r.left - o.left, w: r.width, h: r.height }; };
        // Überschriften bleiben beim folgenden Inhalt
        boxes = [...c.querySelectorAll("tr, li, p, h2, h3, svg[viewBox], [data-keep]")].map((x) => { const r = rel(x); return { top: r.top, bottom: r.bottom + (/^H\d$/.test(x.tagName) ? 60 : 0) }; }).filter((b) => b.bottom > b.top);
        anchors = [...c.querySelectorAll<HTMLAnchorElement>("a[href]")].map((a) => { const r = rel(a); return { x: r.x, y: r.top, w: r.w, h: r.h, href: a.getAttribute("href")! }; }).filter((a) => a.w > 0 && a.h > 0);
      },
    });
    const total = canvas.height / 2;
    for (let start = 0, i = 0; start < total - 1; i++) {
      const top = i ? TOP : 0;
      const end = pageCut(start, start + H - top - BOTTOM, total, boxes);
      const sheet = document.createElement("canvas");
      sheet.width = W * 2;
      sheet.height = H * 2;
      const ctx = sheet.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, sheet.width, sheet.height);
      if (i > 0) {
        // Nur noch Rand übrig → keine Extraseite
        ctx.drawImage(canvas, 0, start * 2, canvas.width, (end - start) * 2, 0, 0, canvas.width, (end - start) * 2);
        if (blank(ctx, sheet.width, Math.ceil((end - start) * 2))) break;
        ctx.fillRect(0, 0, sheet.width, sheet.height);
      }
      if (paper) ctx.drawImage(paper, 0, 0, sheet.width, sheet.height);
      ctx.drawImage(canvas, 0, start * 2, canvas.width, (end - start) * 2, 0, top * 2, canvas.width, (end - start) * 2);
      if (page > 0) pdf.addPage();
      page++;
      if (i === 0 && el.id) firstPage.set(el.id, page);
      pdf.addImage(sheet.toDataURL("image/jpeg", 0.85), "JPEG", 0, 0, 210, 297);
      for (const a of anchors) if (a.y >= start && a.y < end) found.push({ ...a, y: a.y - start + top, page });
      start = end;
    }
  }
  for (const a of found) {
    const target = a.href.startsWith("#") ? firstPage.get(a.href.slice(1)) : undefined;
    if (a.href.startsWith("#") && !target) continue;
    pdf.setPage(a.page);
    pdf.link(a.x * MM, a.y * MM, a.w * MM, a.h * MM, target ? { pageNumber: target } : { url: new URL(a.href, location.href).href });
  }
  pdf.setFontSize(8);
  pdf.setTextColor(115);
  for (let i = 1; i <= page; i++) {
    pdf.setPage(i);
    pdf.text(root.dataset.footer ?? "", 10.5, 289);
    pdf.text(`Seite ${i} von ${page}`, 199.5, 289, { align: "right" });
  }
  return pdf.output("blob");
}
