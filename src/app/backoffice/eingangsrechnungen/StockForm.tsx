"use client";

import { useState } from "react";
import { eur } from "@/lib/labels";
import { stockPurchaseLine } from "../purchase-actions";
import { L } from "../ui";

export function StockForm({ lineId, articleId, count, net, articles, sites }: { lineId: string; articleId: string; count: number; net: number; articles: { id: string; label: string; single: boolean }[]; sites: { id: string; name: string }[] }) {
  const [article, setArticle] = useState(articleId);
  const [n, setN] = useState(String(count));
  const [serials, setSerials] = useState("");
  const single = articles.find((a) => a.id === article)?.single;
  const pieces = Math.max(Number(n) || 0, single ? serials.split(/[\n;,]+/).filter((s) => s.trim()).length : 0);
  return (
    <form action={stockPurchaseLine} className="grid gap-3 sm:grid-cols-6">
      <input type="hidden" name="lineId" value={lineId} />
      <L label="Artikel" className="sm:col-span-3"><select name="articleId" required value={article} onChange={(e) => setArticle(e.target.value)} className="input"><option value="">Bitte wählen …</option>{articles.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></L>
      <L label="Stück"><input name="count" type="number" min={1} step={1} required value={n} onChange={(e) => setN(e.target.value)} className="input" /></L>
      {sites.length > 0 && <L label="Lagerort" className="sm:col-span-2"><select name="siteId" className="input"><option value="">noch nicht verteilt</option>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></L>}
      {single && <L label="Seriennummern, eine pro Zeile (kannst du später nachtragen)" className="sm:col-span-6"><textarea name="serials" rows={Math.min(6, Math.max(2, pieces))} value={serials} onChange={(e) => setSerials(e.target.value)} className="input" /></L>}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-6">
        <button className="btn-primary !px-4 !py-2 text-sm">In den Bestand übernehmen</button>
        {pieces > 0 && <span className="text-sm text-neutral-400">{pieces} × {eur(net / pieces)} netto</span>}
      </div>
    </form>
  );
}
