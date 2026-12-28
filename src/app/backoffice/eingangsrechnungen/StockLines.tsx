import Link from "next/link";
import type { PurchaseLine } from "@prisma/client";
import { prisma } from "@/lib/db";
import { eur } from "@/lib/labels";
import { StockForm } from "./StockForm";

const CATS = ["GERAET", "VERBRAUCH"];

/** Gekaufte Geräte und Kabel aus der Rechnung in den Bestand übernehmen. */
export async function StockLines({ lines, error, canBook }: { lines: PurchaseLine[]; error?: string; canBook: boolean }) {
  const goods = lines.filter((l) => l.stockedAt || (CATS.includes(l.category) && l.net > 0));
  if (!goods.length || (!canBook && !goods.some((l) => l.stockedAt))) return null;
  const [articles, sites] = await Promise.all([
    prisma.article.findMany({ where: { active: true, placeholder: false, isBundle: false, crewPositionId: null }, orderBy: { name: "asc" }, select: { id: true, name: true, number: true, tracking: true } }),
    prisma.site.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
  ]);
  const options = articles.map((a) => ({ id: a.id, label: `${a.number ? `${a.number} ` : ""}${a.name}`, single: a.tracking === "EINZEL" }));
  return (
    <section id="bestand" className="rounded-xl border border-neutral-700 p-4">
      <h2 className="font-semibold">In den Bestand übernehmen</h2>
      <p className="mt-1 text-sm text-neutral-400">Kaufpreis und Kaufdatum kommen aus der Rechnung. Fehlt der Artikel, lege ihn zuerst im <Link href="/backoffice/inventar" className="text-amber-400">Inventar</Link> an, mit Bestand 0.</p>
      {error && <p role="alert" className="mt-3 rounded-lg border border-red-800 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
      {goods.map((l) => (
        <div key={l.id} className="mt-3 border-t border-neutral-800 pt-3">
          <div className="mb-2 flex justify-between gap-3 text-sm"><span>{l.name}</span><span className="tabular-nums">{eur(l.net)}</span></div>
          {l.stockedAt ? (
            <p className="text-sm text-emerald-400">✓ {l.stockedQty} Stück im Bestand{l.articleId && <>, <Link href={`/backoffice/inventar/${l.articleId}`} className="underline">Artikel öffnen</Link></>}</p>
          ) : canBook ? <StockForm lineId={l.id} articleId={l.articleId ?? ""} count={Math.max(1, Math.round(l.quantity))} net={l.net} articles={options} sites={sites} /> : null}
        </div>
      ))}
    </section>
  );
}
