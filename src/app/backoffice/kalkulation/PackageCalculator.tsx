"use client";

import { useState } from "react";
import { numText, packageCalc, parseNum, type PackageData } from "@/lib/costing";
import type { Choice } from "@/lib/costingDb";
import { eur } from "@/lib/labels";
import { saveCalculation } from "./actions";
import { Hint, Num, pctText, Row, Stat } from "./fields";

type CrewChoice = { ref: string; name: string; cost: number; price: number };
type Props = {
  id: string; name: string; packageId: string; bookingId: string; initial: PackageData; scale: string;
  materials: Choice[]; crew: CrewChoice[]; packages: { id: string; name: string; price: number | null }[]; jobs: { id: string; number: number; eventName: string }[];
  canSave: boolean; canPackage: boolean; canJob: boolean;
};
// Während der Eingabe bleiben Zahlen Text, damit „1,“ nicht verschluckt wird
type LineText = { key: number; ref: string | null; name: string; quantity: string; cost: string; price: string };
type HeadKey = "days" | "setupDays" | "setupPct" | "nights" | "mealPerDay" | "hotelPerNight" | "km" | "vehicles" | "kmCost" | "tolls" | "travelMarkupPct" | "discountPct" | "overheadPct" | "profitPct" | "price";
const HEAD: HeadKey[] = ["days", "setupDays", "setupPct", "nights", "mealPerDay", "hotelPerNight", "km", "vehicles", "kmCost", "tolls", "travelMarkupPct", "discountPct", "overheadPct", "profitPct", "price"];
const CUSTOM = "eigene";

let nextKey = 1;
const toText = (l: { ref?: string | null; name: string; quantity?: number; cost: number; price: number }): LineText => ({ key: nextKey++, ref: l.ref ?? null, name: l.name, quantity: numText(l.quantity ?? 1), cost: numText(l.cost), price: numText(l.price) });

export function PackageCalculator(p: Props) {
  const [name, setName] = useState(p.name);
  const [packageId, setPackageId] = useState(p.packageId);
  const [bookingId, setBookingId] = useState(p.bookingId);
  const [head, setHead] = useState(() => Object.fromEntries(HEAD.map((k) => [k, numText(p.initial[k])])) as Record<HeadKey, string>);
  const [material, setMaterial] = useState(() => p.initial.material.map(toText));
  const [crew, setCrew] = useState(() => p.initial.crew.map(toText));
  const [extras, setExtras] = useState(() => p.initial.extras.map(toText));

  const n = (s: string, max = 1e9) => Math.min(max, Math.max(0, parseNum(s) ?? 0));
  const h = (k: HeadKey, max?: number) => n(head[k], max);
  const lines = (list: LineText[]) => list.map((l) => ({ ref: l.ref, name: l.name.slice(0, 200), quantity: n(l.quantity), cost: n(l.cost), price: n(l.price) }));
  const data: PackageData = {
    days: Math.max(1, Math.round(h("days", 60))), setupDays: h("setupDays", 60), setupPct: h("setupPct", 1000), nights: h("nights", 60), mealPerDay: h("mealPerDay"), hotelPerNight: h("hotelPerNight"),
    km: h("km"), vehicles: h("vehicles", 50), kmCost: h("kmCost"), tolls: h("tolls"), travelMarkupPct: h("travelMarkupPct", 1000), discountPct: h("discountPct", 100), overheadPct: h("overheadPct", 1000), profitPct: h("profitPct", 1000),
    price: parseNum(head.price) == null ? null : h("price"),
    material: lines(material), crew: lines(crew), extras: lines(extras).map(({ name, cost, price }) => ({ name, cost, price })),
  };
  const r = packageCalc(data, p.scale);
  const pkg = p.packages.find((x) => x.id === packageId);
  const job = p.jobs.find((x) => x.id === bookingId);
  const field = (k: HeadKey, label: string, hint?: string, placeholder?: string) => <Num label={label} value={head[k]} onChange={(x) => setHead({ ...head, [k]: x })} hint={hint} placeholder={placeholder} />;

  // Zwischenzeitlich geänderte Preise aus Inventar und Tagessätzen
  const fresh = (l: LineText, list: { ref: string; cost: number; price: number }[]) => {
    const c = l.ref && list.find((x) => x.ref === l.ref);
    return c && (numText(c.cost) !== l.cost || numText(c.price) !== l.price) ? { ...l, cost: numText(c.cost), price: numText(c.price) } : l;
  };
  const stale = [...material.map((l) => fresh(l, p.materials) !== l), ...crew.map((l) => fresh(l, p.crew) !== l)].filter(Boolean).length;
  const incomplete = material.filter((l) => p.materials.find((m) => m.ref === l.ref)?.incomplete && parseNum(l.cost) === 0).length;

  const groups = [...new Set(p.materials.map((m) => m.group))];
  const table = (list: LineText[], set: (l: LineText[]) => void, o: { quantity?: boolean; unit: string; empty: string }) => (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-neutral-400 [&_th]:pr-3"><tr>{o.quantity && <th className="w-20 py-1">Anzahl</th>}<th>Bezeichnung</th><th className="w-28">Kosten {o.unit}</th><th className="w-28">Preis {o.unit}</th><th className="w-8" /></tr></thead>
        <tbody>
          {list.map((l) => {
            const cell = (k: "quantity" | "name" | "cost" | "price", label: string) => <input value={l[k]} onChange={(e) => set(list.map((x) => (x.key === l.key ? { ...x, [k]: e.target.value } : x)))} inputMode={k === "name" ? undefined : "decimal"} aria-label={`${label} ${l.name}`} className={`input !px-2 !py-1 ${k === "name" ? "min-w-40" : ""}`} />;
            return (
              <tr key={l.key}>
                {o.quantity && <td className="py-0.5 pr-2">{cell("quantity", "Anzahl")}</td>}
                <td className="pr-2">{cell("name", "Bezeichnung")}</td><td className="pr-2">{cell("cost", "Kosten")}</td><td className="pr-2">{cell("price", "Preis")}</td>
                <td><button type="button" onClick={() => set(list.filter((x) => x.key !== l.key))} aria-label={`${l.name || "Zeile"} entfernen`} className="px-1 text-red-400">×</button></td>
              </tr>
            );
          })}
          {list.length === 0 && <tr><td colSpan={5} className="py-2 text-neutral-500">{o.empty}</td></tr>}
        </tbody>
      </table>
    </div>
  );
  const add = (value: string, choices: { ref: string; name: string; cost: number; price: number }[], list: LineText[], set: (l: LineText[]) => void) => {
    const c = choices.find((x) => x.ref === value);
    if (c) set([...list, toText(c)]);
    else if (value === CUSTOM) set([...list, toText({ name: "", cost: 0, price: 0 })]);
  };
  const box = "rounded-xl border border-neutral-700 p-4";
  return (
    <form action={saveCalculation} className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      {/* nicht „id“ nennen: das verdeckt form.id, und React verliert dann den Wert des geklickten Knopfs */}
      <input type="hidden" name="calculationId" value={p.id} />
      <input type="hidden" name="data" value={JSON.stringify(data)} />
      <div className="space-y-4">
        <section className={`${box} grid gap-3 sm:grid-cols-3`}>
          <label className="block"><span className="mb-1 block text-xs text-neutral-400">Name</span><input name="name" value={name} onChange={(e) => setName(e.target.value)} className="input" /></label>
          <label className="block"><span className="mb-1 block text-xs text-neutral-400">Gehört zu Paket</span><select name="packageId" value={packageId} onChange={(e) => setPackageId(e.target.value)} className="input"><option value="">–</option>{p.packages.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
          <label className="block"><span className="mb-1 block text-xs text-neutral-400">Gehört zu Job</span><select name="bookingId" value={bookingId} onChange={(e) => setBookingId(e.target.value)} className="input"><option value="">–</option>{p.jobs.map((x) => <option key={x.id} value={x.id}>#{x.number} {x.eventName}</option>)}</select></label>
          {field("days", "Veranstaltungstage", `Mietfaktor ${r.factor.toLocaleString("de-DE")}`)}
          {field("setupDays", "Auf-/Abbau, Reisetage")}
          {field("nights", "Nächte")}
        </section>
        <section className={box}>
          <h2 className="mb-2 font-semibold">Technik</h2>
          {incomplete > 0 && <div className="mb-2"><Hint>Bei {incomplete} {incomplete === 1 ? "Zeile" : "Zeilen"} fehlen Neupreise. Die Kosten stehen deshalb auf 0.</Hint></div>}
          {table(material, setMaterial, { quantity: true, unit: "/ Tag (€)", empty: "Noch keine Technik." })}
          <select value="" onChange={(e) => add(e.target.value, p.materials, material, setMaterial)} aria-label="Technik hinzufügen" className="input mt-2">
            <option value="">+ Anlage, Set oder Gerät hinzufügen …</option>
            <option value={CUSTOM}>Eigene Zeile, z. B. Zumiete</option>
            {groups.map((g) => <optgroup key={g} label={g}>{p.materials.filter((m) => m.group === g).map((m) => <option key={m.ref} value={m.ref}>{m.name}{m.price ? ` (${eur(m.price)})` : ""}</option>)}</optgroup>)}
          </select>
        </section>
        <section className={box}>
          <h2 className="mb-2 font-semibold">Personal</h2>
          {table(crew, setCrew, { quantity: true, unit: "/ Tag (€)", empty: "Noch kein Personal." })}
          <select value="" onChange={(e) => add(e.target.value, p.crew, crew, setCrew)} aria-label="Personal hinzufügen" className="input mt-2">
            <option value="">+ Position hinzufügen …</option>
            <option value={CUSTOM}>Eigene Zeile</option>
            {p.crew.map((c) => <option key={c.ref} value={c.ref}>{c.name}{c.cost ? ` (${eur(c.cost)})` : ""}</option>)}
          </select>
        </section>
        <section className={box}>
          <h2 className="mb-3 font-semibold">Fahrt, Verpflegung, Übernachtung</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {field("km", "Einfache Strecke (km)", "Hin- und Rückfahrt werden gerechnet")}
            {field("vehicles", "Fahrzeuge")}
            {field("kmCost", "Kosten / km (€)")}
            {field("tolls", "Maut, Parken gesamt (€)")}
            {field("mealPerDay", "Verpflegung / Person und Tag (€)")}
            {field("hotelPerNight", "Hotel / Person und Nacht (€)")}
          </div>
        </section>
        <section className={box}>
          <h2 className="mb-2 font-semibold">Sonstiges</h2>
          {table(extras, setExtras, { unit: "gesamt (€)", empty: "Z. B. Internet vor Ort, Genehmigungen, Lizenzen." })}
          <button type="button" onClick={() => setExtras([...extras, toText({ name: "", cost: 0, price: 0 })])} className="btn-ghost mt-2">+ Zeile</button>
        </section>
        <section className={box}>
          <h2 className="mb-3 font-semibold">Aufschläge</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {field("overheadPct", "Gemeinkosten (%)", "Büro, Werbung, Software")}
            {field("profitPct", "Mindestgewinn (%)")}
            {field("discountPct", "Paketrabatt auf Technik (%)", "Anlagen haben ihren Set-Nachlass schon drin")}
            {field("travelMarkupPct", "Aufschlag Reisekosten (%)")}
            {field("setupPct", "Tagessatz an Auf-/Abbautagen (%)")}
          </div>
        </section>
      </div>
      <aside className="space-y-3 lg:sticky lg:top-4">
        <Stat label="Empfohlener Paketpreis (netto)" value={eur(r.suggested)} note={r.floorWins ? "begrenzt durch Kosten plus Mindestgewinn" : "aus den Einzelpreisen"} tone="main" />
        {field("price", "Dein Paketpreis (€)", "leer = Empfehlung", numText(r.suggested))}
        <Stat label="Bleibt übrig" value={eur(r.profit)} note={`${pctText(r.marginPct)} vom Preis, nach allen Kosten`} tone={r.profit < 0 ? "bad" : "good"} />
        <section className={`${box} text-sm`}>
          <table className="w-full">
            <thead className="text-left text-xs text-neutral-400 [&_th]:pr-3"><tr><th className="pb-1">Block</th><th className="text-right">Kosten</th><th className="text-right">Preis</th></tr></thead>
            <tbody>{r.blocks.map((b) => <tr key={b.key} className="border-t border-neutral-800"><td className="py-1">{b.label}</td><td className="text-right tabular-nums">{eur(b.cost)}</td><td className="text-right tabular-nums">{eur(b.price)}</td></tr>)}
              <tr className="border-t border-neutral-600 font-semibold"><td className="py-1">Summe</td><td className="text-right tabular-nums">{eur(r.cost)}</td><td className="text-right tabular-nums">{eur(r.single)}</td></tr></tbody>
          </table>
          <div className="mt-3 border-t border-neutral-800 pt-2">
            {r.discount > 0 && <Row label="Paketrabatt" value={-r.discount} />}
            <Row label="Gemeinkosten" value={r.overhead} />
            <Row label="Untergrenze" value={r.floor} note="Kosten, Gemeinkosten, Mindestgewinn" />
            <Row label="Preis pro Tag" value={r.perDay} note="passend zur Mietstaffel, mit allem, was links steht (auch Fahrt und Hotel)" strong />
          </div>
        </section>
        {stale > 0 && <button type="button" onClick={() => { setMaterial(material.map((l) => fresh(l, p.materials))); setCrew(crew.map((l) => fresh(l, p.crew))); }} className="btn-ghost w-full">{stale} {stale === 1 ? "Zeile weicht" : "Zeilen weichen"} von den Stammwerten ab: neu laden</button>}
        {p.canSave && (
          <div className="space-y-2">
            <button className="btn-primary w-full !py-2 text-sm">Kalkulation speichern</button>
            {p.canPackage && pkg && <button name="apply" value="package" className="btn-ghost w-full">Als Preis pro Tag ins Paket {pkg.name} übernehmen{pkg.price != null && <span className="block text-xs text-neutral-500">bisher {eur(pkg.price)}, neu {eur(r.perDay)}</span>}</button>}
            {p.canJob && job && <button name="apply" value="job" className="btn-ghost w-full">Als Pauschale in Job #{job.number} einfügen</button>}
          </div>
        )}
      </aside>
    </form>
  );
}
