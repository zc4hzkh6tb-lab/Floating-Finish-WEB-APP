"use client";

import { useRef, useState } from "react";

/** Unterschrift mit Finger oder Maus; Ergebnis als PNG-Data-URL im versteckten Feld. */
export function SignaturePad({ name = "signature" }: { name?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [data, setData] = useState("");
  const drawing = useRef(false);
  const pos = (e: React.PointerEvent) => { const r = canvas.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) * canvas.current!.width) / r.width, y: ((e.clientY - r.top) * canvas.current!.height) / r.height }; };
  const down = (e: React.PointerEvent) => { drawing.current = true; const c = canvas.current!.getContext("2d")!; const p = pos(e); c.beginPath(); c.moveTo(p.x, p.y); canvas.current!.setPointerCapture(e.pointerId); };
  const move = (e: React.PointerEvent) => { if (!drawing.current) return; const c = canvas.current!.getContext("2d")!; c.lineWidth = 2.5; c.lineCap = "round"; c.strokeStyle = "#111"; const p = pos(e); c.lineTo(p.x, p.y); c.stroke(); };
  const up = () => { drawing.current = false; setData(canvas.current!.toDataURL("image/png")); };
  const clear = () => { canvas.current!.getContext("2d")!.clearRect(0, 0, 600, 180); setData(""); };
  return (
    <div>
      <input type="hidden" name={name} value={data} />
      <canvas ref={canvas} width={600} height={180} onPointerDown={down} onPointerMove={move} onPointerUp={up} className="h-32 w-full touch-none rounded border border-neutral-400 bg-white" />
      <div className="mt-1 flex justify-between text-xs text-neutral-500"><span>Hier unterschreiben</span><button type="button" onClick={clear} className="underline">löschen</button></div>
    </div>
  );
}
