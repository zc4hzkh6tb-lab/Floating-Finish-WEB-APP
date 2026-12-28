// PDF im Browser aus der Druckansicht erzeugen (kein Server-Chrome nötig).
import type { jsPDF as Pdf } from "jspdf";

function blank(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const px = ctx.getImageData(0, 0, w, h).data;
  for (let i = 0; i < px.length; i += 4) if (px[i] < 235 || px[i + 1] < 235 || px[i + 2] < 235) return false;
  return true;
}
const skip = (n: Element) => n.classList?.contains("print:hidden") ?? false;

/** Kann das Dokument auf dieser Seite sauber auf A4-Seiten verteilt werden? */
export const hasPages = () => !!document.querySelector("[data-doc-sheet] [data-doc-page]");

/**
 * Erzeugt aus dem Dokument (Element mit data-doc-sheet) ein A4-PDF – Steuerelemente (print:hidden) werden ausgelassen.
 * print lässt vorgedrucktes Briefpapier weg, weil es schon im Drucker liegt.
 */
export async function makePdf(print = false): Promise<Blob> {
  const el = document.querySelector<HTMLElement>("[data-doc-sheet]");
  if (!el) throw new Error("Dokument nicht gefunden");
  const pages = [...el.querySelectorAll<HTMLElement>("[data-doc-page]")];
  return paged(el, pages, print);
}

const W = 794; // A4-Breite in CSS-Pixeln
const H = 1123;
const MM = 210 / W;
const NUMBER = 22; // Platz für die Seitenzahl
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

/** Jede data-doc-page beginnt auf einer neuen Seite. Briefpapier, Ränder und Fußzeile gelten für jede A4-Seite, Links bleiben anklickbar. */
async function paged(root: HTMLElement, parts: HTMLElement[], print: boolean): Promise<Blob> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);
  await document.fonts.ready;
  const load = (src?: string) => (src && !(print && root.dataset.preprinted) ? loadImage(src) : null);
  const [paper, paperNext] = await Promise.all([load(root.dataset.paper), load(root.dataset.paperNext)]);
  const top = Number(root.dataset.top ?? 10.5) / MM;
  const bottom = Number(root.dataset.bottom ?? 0) / MM;
  const numbers = !!root.dataset.numbers;
  const options = { scale: 2, backgroundColor: null, useCORS: true, ignoreElements: skip, windowWidth: 1100 };
  const footerEl = root.querySelector<HTMLElement>("[data-doc-footer]");
  const footer = footerEl && (await html2canvas(footerEl, { ...options, onclone: (_doc, c) => { c.style.width = `${W}px`; } }));
  const footerH = footer ? footer.height / 2 : 0;
  const reserve = Math.max(bottom + footerH + (numbers ? NUMBER : 0), 24);
  const pdf: Pdf = new jsPDF({ unit: "mm", format: "a4" });
  const found: (Anchor & { page: number })[] = [];
  const firstPage = new Map<string, number>();
  const bare = new Set<number>();
  let page = 0;
  for (const el of parts) {
    let boxes: Box[] = [];
    let anchors: Anchor[] = [];
    const isBare = !!el.dataset.docBare;
    const canvas = await html2canvas(el, {
      ...options,
      onclone: (_doc, c) => {
        c.style.width = `${W}px`;
        c.style.background = "transparent";
        c.dataset.pdf = "1";
        // html2canvas macht aus ::before/::after eigene Elemente: Das Briefpapier kommt hier aber je A4-Seite dazu
        c.querySelectorAll(":scope > html2canvaspseudoelement").forEach((x) => x.remove());
        if (!isBare) c.style.paddingBottom = "0";
        c.querySelectorAll<HTMLElement>("[data-pdf-only]").forEach((x) => x.style.setProperty("display", "block", "important"));
        const o = c.getBoundingClientRect();
        const rel = (x: Element) => { const r = x.getBoundingClientRect(); return { top: r.top - o.top, bottom: r.bottom - o.top, x: r.left - o.left, w: r.width, h: r.height }; };
        // Überschriften bleiben beim folgenden Inhalt
        boxes = [...c.querySelectorAll("tr, li, p, h2, h3, svg[viewBox], [data-keep]")].map((x) => { const r = rel(x); return { top: r.top, bottom: r.bottom + (/^H\d$/.test(x.tagName) ? 60 : 0) }; }).filter((b) => b.bottom > b.top);
        anchors = [...c.querySelectorAll<HTMLAnchorElement>("a[href]")].map((a) => { const r = rel(a); return { x: r.x, y: r.top, w: r.w, h: r.h, href: a.getAttribute("href")! }; }).filter((a) => a.w > 0 && a.h > 0);
      },
    });
    const total = isBare ? Math.min(H, canvas.height / 2) : canvas.height / 2;
    for (let start = 0, i = 0; start < total - 1; i++) {
      const y = i ? top : 0;
      const end = isBare ? total : pageCut(start, start + H - y - reserve, total, boxes);
      const h = Math.round((end - start) * 2);
      const sheet = document.createElement("canvas");
      sheet.width = W * 2;
      sheet.height = H * 2;
      const ctx = sheet.getContext("2d")!;
      const white = () => { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, sheet.width, sheet.height); };
      const from = Math.round(start * 2);
      white();
      if (i > 0) {
        // Nur noch Rand übrig → keine Extraseite
        ctx.drawImage(canvas, 0, from, canvas.width, h, 0, 0, canvas.width, h);
        if (blank(ctx, sheet.width, h)) break;
        white();
      }
      // Titelseiten füllen das ganze Blatt, das Briefpapier beginnt danach mit seiner ersten Seite
      const back = isBare ? null : page > bare.size ? paperNext : paper;
      if (back) ctx.drawImage(back, 0, 0, sheet.width, sheet.height);
      ctx.drawImage(canvas, 0, from, canvas.width, h, 0, Math.round(y * 2), canvas.width, h);
      if (footer && !isBare) ctx.drawImage(footer, 0, Math.round((H - bottom - footerH - (numbers ? NUMBER : 0)) * 2));
      if (page > 0) pdf.addPage();
      page++;
      if (isBare) bare.add(page);
      if (i === 0 && el.id) firstPage.set(el.id, page);
      pdf.addImage(sheet.toDataURL("image/jpeg", 0.88), "JPEG", 0, 0, 210, 297);
      for (const a of anchors) if (a.y >= start && a.y < end) found.push({ ...a, y: a.y - start + y, page });
      start = end;
    }
  }
  for (const a of found) {
    const target = a.href.startsWith("#") ? firstPage.get(a.href.slice(1)) : undefined;
    if (a.href.startsWith("#") && !target) continue;
    pdf.setPage(a.page);
    pdf.link(a.x * MM, a.y * MM, a.w * MM, a.h * MM, target ? { pageNumber: target } : { url: new URL(a.href, location.href).href });
  }
  if (numbers && page > 1) {
    pdf.setFontSize(8);
    pdf.setTextColor(115);
    for (let i = 1; i <= page; i++) {
      if (bare.has(i)) continue;
      pdf.setPage(i);
      pdf.text(`Seite ${i} von ${page}`, 210 - Number(root.dataset.side ?? 10.5), 297 - (bottom + 9) * MM, { align: "right" });
    }
  }
  return pdf.output("blob");
}
