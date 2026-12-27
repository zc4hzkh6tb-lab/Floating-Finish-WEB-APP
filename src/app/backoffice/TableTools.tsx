"use client";

import { useEffect, useRef } from "react";

const EDGE = 8; // px am rechten Rand der Kopfzelle zum Ziehen
const MIN = 40;
const STORE = "ff-spalten:";

const headCells = (t: HTMLTableElement) => (t.tHead?.rows.length === 1 ? [...t.tHead.rows[0].cells] : []);
const resizable = (t: HTMLTableElement) => {
  const cells = headCells(t);
  return cells.length > 1 && cells.every((c) => c.colSpan === 1);
};

/** Schlüssel aus Seite (ohne IDs) und Spaltentiteln (ohne Sortierpfeile), damit jede Tabelle ihre Breiten behält. */
function storeKey(t: HTMLTableElement) {
  const path = window.location.pathname.split("/").map((s) => (s.length > 18 ? "*" : s)).join("/");
  return STORE + path + "|" + headCells(t).map((c) => (c.textContent ?? "").replace(/[^\p{L}\p{N}]/gu, "")).join(",");
}

function setWidths(t: HTMLTableElement, widths: number[] | null) {
  headCells(t).forEach((c, i) => (c.style.width = widths ? `${widths[i]}px` : ""));
  t.style.tableLayout = widths ? "fixed" : "";
  t.style.width = widths ? `${widths.reduce((a, b) => a + b, 0)}px` : "";
  t.toggleAttribute("data-ff-sized", !!widths);
}

/**
 * Für alle Listen im Backoffice: Titelzeile bleibt im Bild, bis die Tabelle endet, und Spalten lassen sich am
 * rechten Rand des Titels ziehen (Doppelklick = zurücksetzen). Breiten werden je Browser gemerkt.
 * Dokumente (weiße Blätter) bleiben unverändert.
 */
export function TableTools({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current!;
    const tables = new Set<HTMLTableElement>();
    let frame = 0;

    // Titelzeile: Passt die Tabelle in ihren Rahmen, übernimmt CSS (sticky). Muss der Rahmen quer scrollen, geht
    // sticky nicht am Fenster, dann wird die Titelzeile beim Scrollen nachgeführt.
    const place = () => {
      const bar = el.querySelector("nav.sticky");
      const top = bar ? bar.getBoundingClientRect().height : 0;
      el.style.setProperty("--ff-top", `${top}px`);
      for (const t of tables) {
        const box = t.parentElement!;
        const head = t.tHead!;
        const fits = t.offsetWidth <= box.clientWidth + 1;
        if (box.hasAttribute("data-ff-fits") !== fits) box.toggleAttribute("data-ff-fits", fits);
        const r = t.getBoundingClientRect();
        const shift = fits ? 0 : Math.round(Math.min(Math.max(0, top - r.top), Math.max(0, r.height - head.offsetHeight)));
        const v = shift ? `translateY(${shift}px)` : "";
        if (head.style.transform !== v) head.style.transform = v;
      }
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; place(); });
    };
    const sizes = new ResizeObserver(schedule);

    // Kartenansicht am Handy (.ff-cards): Spaltentitel an die Zellen schreiben, leere Zellen markieren
    const label = () => {
      for (const t of el.querySelectorAll<HTMLTableElement>("table.ff-cards")) {
        const titles = headCells(t).map((c) => (c.textContent ?? "").replace(/[▲▼↕]/g, "").trim());
        for (const r of t.tBodies[0]?.rows ?? []) for (const [i, c] of [...r.cells].entries()) {
          if (c.colSpan > 1) continue;
          if (titles[i] && c.getAttribute("data-l") !== titles[i]) c.setAttribute("data-l", titles[i]);
          c.toggleAttribute("data-empty", /^[–-]?$/.test((c.textContent ?? "").trim()) && !c.querySelector("input, select, button, a, img"));
        }
      }
    };

    const scan = () => {
      label();
      for (const t of tables) if (!t.isConnected) { tables.delete(t); sizes.unobserve(t); }
      for (const t of el.querySelectorAll("table")) {
        if (tables.has(t) || !t.tHead || t.closest("[data-doc-sheet], .bg-white")) continue;
        tables.add(t);
        t.setAttribute("data-ff-table", resizable(t) ? "resize" : "");
        sizes.observe(t);
        if (t.parentElement) sizes.observe(t.parentElement);
        if (!resizable(t)) continue;
        try {
          const w = JSON.parse(localStorage.getItem(storeKey(t)) ?? "null");
          if (Array.isArray(w) && w.length === headCells(t).length) setWidths(t, w);
        } catch {}
      }
      schedule();
    };

    const hit = (e: MouseEvent) => {
      const target = e.target as Element;
      const th = target.closest?.("th");
      const t = th?.closest("table");
      if (!th || !t || !tables.has(t) || !resizable(t)) return null;
      return th.getBoundingClientRect().right - e.clientX <= EDGE ? { t, i: th.cellIndex } : null;
    };

    let stopDrag: (() => void) | null = null;
    const down = (e: MouseEvent) => {
      const h = e.button === 0 ? hit(e) : null;
      if (!h) return;
      e.preventDefault();
      const start = headCells(h.t).map((c) => c.getBoundingClientRect().width);
      const x = e.clientX;
      let widths: number[] | null = null;
      const move = (m: MouseEvent) => {
        if (!widths && Math.abs(m.clientX - x) < 3) return;
        widths = start.map((w, i) => Math.round(i === h.i ? Math.max(MIN, w + m.clientX - x) : w));
        setWidths(h.t, widths);
      };
      const up = () => {
        stopDrag?.();
        if (widths) try { localStorage.setItem(storeKey(h.t), JSON.stringify(widths)); } catch {}
      };
      stopDrag = () => {
        window.removeEventListener("mousemove", move);
        window.removeEventListener("mouseup", up);
        document.documentElement.removeAttribute("data-ff-resizing");
        stopDrag = null;
      };
      document.documentElement.setAttribute("data-ff-resizing", "");
      window.addEventListener("mousemove", move);
      window.addEventListener("mouseup", up);
    };
    // Klick am Rand soll nicht sortieren
    const click = (e: MouseEvent) => { if (hit(e)) { e.preventDefault(); e.stopPropagation(); } };
    const reset = (e: MouseEvent) => {
      const h = hit(e);
      if (!h) return;
      setWidths(h.t, null);
      try { localStorage.removeItem(storeKey(h.t)); } catch {}
    };

    scan();
    const dom = new MutationObserver(scan);
    dom.observe(el, { childList: true, subtree: true });
    el.addEventListener("mousedown", down);
    el.addEventListener("click", click, true);
    el.addEventListener("dblclick", reset);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      stopDrag?.();
      cancelAnimationFrame(frame);
      dom.disconnect();
      sizes.disconnect();
      el.removeEventListener("mousedown", down);
      el.removeEventListener("click", click, true);
      el.removeEventListener("dblclick", reset);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  return <div ref={root}>{children}</div>;
}
