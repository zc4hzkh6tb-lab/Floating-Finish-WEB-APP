"use client";

import Link from "next/link";
import { useState } from "react";
import { numText, parseNum, setCalc, type Part, type Rules } from "@/lib/costing";
import { eur } from "@/lib/labels";
import { saveSet } from "./actions";
import { Hint, Num, pctText, Row, Stat } from "./fields";

type Props = { setRef: string; parts: Part[]; saved: { discountPct: number | null; extraPurchase: number | null }; current: number | null; rules: Rules; canSave: boolean; canApply: boolean };

export function SetCalculator({ setRef, parts, saved, current, rules, canSave, canApply }: Props) {
  const [discount, setDiscount] = useState(numText(saved.discountPct));
  const [extra, setExtra] = useState(numText(saved.extraPurchase));
  const [own, setOwn] = useState("");
  const r = setCalc(parts, { discountPct: parseNum(discount), extraPurchase: parseNum(extra) }, rules);
  const price = parseNum(own) ?? r.suggested;
  const profit = price == null ? 0 : price * r.share - r.cost;
  return (
    <form action={saveSet} className="space-y-4">
      <input type="hidden" name="ref" value={setRef} />
      {(r.noCost > 0 || r.noPrice > 0) && <Hint>Das Ergebnis ist noch zu niedrig: Bei {r.noCost} {r.noCost === 1 ? "Teil" : "Teilen"} fehlt der Neupreis{r.noPrice > 0 && `, davon ${r.noPrice} auch ohne Mietpreis`}. Klick unten auf den Artikel, um ihn einzutragen.</Hint>}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-neutral-700 p-4">
          <h2 className="mb-3 font-semibold">Einstellungen für dieses Set</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Num label="Set-Nachlass (%)" name="discountPct" value={discount} onChange={setDiscount} placeholder={numText(rules.general.setDiscountPct)} hint="leer = Vorgabe" />
            <Num label="Rack, Case, Einbau (Neupreis €)" name="extraPurchase" value={extra} onChange={setExtra} placeholder="0" hint="was es nur für das Set gibt" />
            <Num label="Dein Setpreis je Tag (€)" value={own} onChange={setOwn} placeholder={numText(r.suggested)} hint="leer = Vorschlag" />
            <input type="hidden" name="price" value={numText(price)} />
          </div>
        </section>
        <div className="grid gap-3 sm:grid-cols-2">
          <Stat label="Vorschlag je Tag" value={r.suggested != null ? eur(r.suggested) : "–"} note={r.floorWins ? "begrenzt durch die Kosten plus Mindestgewinn" : `Einzelmieten minus ${pctText(r.discountPct)}`} tone="main" />
          <Stat label="Bleibt je Miettag übrig" value={eur(profit)} note={price != null && price > 0 ? `bei ${eur(price)}, das sind ${pctText((profit / (price * r.share)) * 100)} vom Umsatz` : undefined} tone={profit < 0 ? "bad" : "good"} />
          {current != null && <Stat label="Preis jetzt" value={eur(current)} />}
          {price != null && r.sum > 0 && <Stat label={price <= r.sum ? "Kunde spart gegenüber einzeln" : "Teurer als einzeln"} value={eur(Math.abs(r.sum - price))} note={pctText((Math.abs(r.sum - price) / r.sum) * 100)} />}
        </div>
      </div>
      <section className="overflow-x-auto rounded-xl border border-neutral-700 p-4 text-sm">
        <h2 className="mb-2 font-semibold">Teile</h2>
        <table className="w-full">
          <thead className="text-left text-xs text-neutral-400 [&_th]:pr-3"><tr><th className="py-1">Menge</th><th>Artikel</th><th className="text-right">Mietpreis / Tag</th><th className="text-right">Summe Miete</th><th className="text-right">Summe Kosten</th></tr></thead>
          <tbody>
            {parts.map((p, i) => (
              <tr key={i} className="border-t border-neutral-800">
                <td className="py-1">{p.quantity.toLocaleString("de-DE")}</td>
                <td>{p.id ? <Link href={`/backoffice/kalkulation/geraete/${p.id}`} className="text-amber-400 hover:underline">{p.name}</Link> : p.name}</td>
                <td className="text-right">{p.price != null ? eur(p.price) : "–"}</td>
                <td className="text-right">{p.price != null ? eur(p.price * p.quantity) : "–"}</td>
                <td className="text-right">{p.cost != null ? eur(p.cost * p.quantity) : <span className="text-amber-300">Neupreis fehlt</span>}</td>
              </tr>
            ))}
            {r.extra && <tr className="border-t border-neutral-800"><td className="py-1">1</td><td>Rack, Case, Einbau</td><td className="text-right">{eur(r.extra.suggested)}</td><td className="text-right">{eur(r.extra.suggested)}</td><td className="text-right">{eur(r.extra.costPerDay)}</td></tr>}
          </tbody>
        </table>
        <div className="mt-3 max-w-md">
          <Row label="Summe Einzelmieten" value={r.sum} strong />
          <Row label={`Nach ${pctText(r.discountPct)} Nachlass`} value={r.discounted} />
          <Row label="Untergrenze" value={r.floor} note={`Kosten ${eur(r.cost)} plus ${pctText(rules.general.minProfitPct)} Mindestgewinn, mit Ausgleich der Mietstaffel`} />
        </div>
      </section>
      {canSave && (
        <div className="flex flex-wrap gap-3">
          <button className="btn-primary !px-4 !py-2 text-sm">Kalkulation speichern</button>
          {canApply && price != null && <button name="apply" value="1" className="btn-ghost">Speichern und {eur(price)} als Setpreis übernehmen</button>}
        </div>
      )}
    </form>
  );
}
