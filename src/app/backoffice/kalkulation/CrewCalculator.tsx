"use client";

import { useState } from "react";
import { emptyPackage, numText, packageCalc, parseNum, type Rules } from "@/lib/costing";
import { eur } from "@/lib/labels";
import { Hint, Num, pctText, Stat } from "./fields";

type Rate = { id: string; name: string; cost: number; price: number };

/** Schnellrechner für Personal auf einem Job. Speichert nichts, für ganze Jobs gibt es die Pakete. */
export function CrewCalculator({ rates, rules }: { rates: Rate[]; rules: Rules }) {
  const g = rules.general;
  const [role, setRole] = useState(rates.find((r) => r.cost > 0)?.id ?? rates[0]?.id ?? "");
  const [v, setV] = useState({ persons: "1", cost: "", price: "", days: "1", setupDays: "1", nights: "1", meal: "", hotel: "", km: "0", kmCost: "", tolls: "" });
  const rate = rates.find((r) => r.id === role);
  const n = (k: keyof typeof v, fallback = 0) => Math.max(0, parseNum(v[k]) ?? fallback);
  const field = (k: keyof typeof v, label: string, placeholder?: string, hint?: string) => <Num label={label} value={v[k]} onChange={(x) => setV({ ...v, [k]: x })} placeholder={placeholder} hint={hint} />;
  const cost = n("cost", rate?.cost ?? 0);
  // Eigener Einkauf ohne eigenen Verkauf: üblicher Aufschlag
  const salesRate = n("price", parseNum(v.cost) != null ? cost * (1 + g.crewProfitPct / 100) : (rate?.price ?? 0));
  const days = Math.min(60, Math.max(1, Math.round(n("days", 1))));
  const r = packageCalc({ ...emptyPackage(rules), days, setupDays: n("setupDays"), nights: n("nights"), mealPerDay: n("meal", g.mealPerDay), hotelPerNight: n("hotel", g.hotelPerNight), km: n("km"), kmCost: n("kmCost", g.kmCar), tolls: n("tolls"), crew: [{ ref: null, name: "", quantity: n("persons", 1), cost, price: salesRate }] }, rules.scale);
  const left = r.single - r.cost;
  const workDays = days + n("setupDays");
  return (
    <section className="rounded-xl border border-neutral-700 p-4">
      <h2 className="mb-3 font-semibold">Schnellrechner</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="grid content-start gap-3 sm:grid-cols-3">
          <label className="block sm:col-span-2"><span className="mb-1 block text-xs text-neutral-400">Position</span><select value={role} onChange={(e) => { setRole(e.target.value); setV({ ...v, cost: "", price: "" }); }} className="input">{rates.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
          {field("persons", "Personen")}
          {field("cost", "Einkauf / Tag (€)", numText(rate?.cost))}
          {field("price", "Verkauf / Tag (€)", numText(salesRate))}
          {field("days", "Veranstaltungstage")}
          {field("setupDays", "Auf-/Abbau, Reisetage")}
          {field("nights", "Nächte")}
          {field("hotel", "Hotel / Nacht (€)", numText(g.hotelPerNight))}
          {field("meal", "Verpflegung / Tag (€)", numText(g.mealPerDay))}
          {field("km", "Einfache Strecke (km)")}
          {field("kmCost", "Kosten / km (€)", numText(g.kmCar), "Pkw, gemeinsame Fahrt")}
          {field("tolls", "Maut, Parken (€)", "0")}
        </div>
        <div className="space-y-3">
          {cost === 0 && <Hint>Für diese Position ist noch kein Tagessatz hinterlegt. Trag ihn hier oder unten in der Tabelle ein.</Hint>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Stat label="Kostet dich insgesamt" value={eur(r.cost)} note={r.persons > 0 && workDays > 0 ? `${eur(r.cost / r.persons / workDays)} je Person und Tag` : undefined} />
            <Stat label="Bleibt übrig" value={eur(left)} note={r.single > 0 ? `${pctText((left / r.single) * 100)} vom Preis, vor Gemeinkosten` : undefined} tone={left < 0 ? "bad" : "good"} />
          </div>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-neutral-400 [&_th]:pr-3"><tr><th className="py-1">Posten</th><th className="text-right">Kosten</th><th className="text-right">Preis für den Kunden</th></tr></thead>
            <tbody>
              {r.blocks.filter((b) => !["material", "extras"].includes(b.key)).map((b) => <tr key={b.key} className="border-t border-neutral-800"><td className="py-1">{b.label}</td><td className="text-right tabular-nums">{eur(b.cost)}</td><td className="text-right tabular-nums">{eur(b.price)}</td></tr>)}
              <tr className="border-t border-neutral-600 font-semibold"><td className="py-1">Summe</td><td className="text-right tabular-nums">{eur(r.cost)}</td><td className="text-right tabular-nums">{eur(r.single)}</td></tr>
            </tbody>
          </table>
          <p className="text-xs text-neutral-500">Reisekosten gehen mit {numText(g.travelMarkupPct)} % Aufschlag an den Kunden (änderbar unter Vorgaben). Auf- und Abbautage zählen mit vollem Tagessatz.</p>
        </div>
      </div>
    </section>
  );
}
