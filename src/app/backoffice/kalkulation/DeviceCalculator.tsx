"use client";

import Link from "next/link";
import { useState } from "react";
import type { ArticleKind, Costing } from "@prisma/client";
import { atPrice, deviceCalc, deviceSuggestions, numText, parseNum, type LineSums, type Rules } from "@/lib/costing";
import { eur } from "@/lib/labels";
import { saveDevice } from "./actions";
import { Hint, Num, pctText, Row, Stat } from "./fields";

const KEYS = ["newPrice", "residualPct", "lifeYears", "daysPerYear", "care", "maintenance", "repair", "other", "profitPct"] as const;
type Key = (typeof KEYS)[number];
type Props = {
  article: { id: string; kind: ArticleKind; purchasePrice: number | null; rentalPrice: number | null };
  saved: Costing | null;
  rules: Rules;
  lines: LineSums;
  costsHref: string | null;
  actual: { days: number; repair: number; reports: number };
  canSave: boolean;
  canApply: boolean;
};

export function DeviceCalculator({ article, saved, rules, lines, costsHref, actual, canSave, canApply }: Props) {
  const [v, setV] = useState(() => Object.fromEntries(KEYS.map((k) => [k, numText(saved?.[k])])) as Record<Key, string>);
  const [own, setOwn] = useState("");
  const input = Object.fromEntries(KEYS.map((k) => [k, parseNum(v[k])])) as Record<Key, number | null>;
  const newPrice = input.newPrice ?? article.purchasePrice;
  const s = deviceSuggestions(newPrice ?? 0, article.kind, rules);
  const k = rules.kinds[article.kind];
  const r = deviceCalc({ ...input, newPrice, lines }, article.kind, rules);
  const price = parseNum(own) ?? r?.suggested ?? null;
  const res = r && price != null ? atPrice(r, price) : null;
  const now = r && article.rentalPrice != null ? atPrice(r, article.rentalPrice) : null;
  const field = (key: Key, label: string, placeholder: string, hint?: string) => <Num label={label} name={key} value={v[key]} onChange={(x) => setV({ ...v, [key]: x })} placeholder={placeholder} hint={hint} />;
  /** Steht zu dieser Art etwas in den Stammdaten des Artikels, gilt das. Der alte Handwert bleibt gespeichert. */
  const running = (key: "care" | "maintenance" | "repair" | "other", label: string, hint: string) =>
    lines[key] == null ? field(key, label, numText(s[key]), hint) : (
      <div>
        <span className="mb-1 block text-xs text-neutral-400">{label}</span>
        <input type="hidden" name={key} value={v[key]} />
        <div className="input !bg-transparent">{numText(lines[key])}</div>
        <span className="mt-1 block text-xs text-neutral-500">{costsHref ? <Link href={costsHref} className="text-amber-400 hover:underline">aus den Stammdaten des Artikels</Link> : "aus den Stammdaten des Artikels"}</span>
      </div>
    );
  const days1 = (n: number) => n.toLocaleString("de-DE", { maximumFractionDigits: 1 });
  return (
    <form action={saveDevice} className="space-y-4">
      {/* nicht „id“ nennen: das verdeckt form.id, und React verliert dann den Wert des geklickten Knopfs */}
      <input type="hidden" name="articleId" value={article.id} />
      <p className="text-sm text-neutral-400">Leere Felder rechnen mit dem grauen Vorschlag aus den Vorgaben. Alles gilt für ein Stück, netto.</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <section className="rounded-xl border border-neutral-700 p-4">
            <h2 className="mb-3 font-semibold">Anschaffung und Nutzung</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {field("newPrice", "Neupreis (€)", article.purchasePrice != null ? numText(article.purchasePrice) : "bitte eintragen", article.purchasePrice != null ? "leer = Einkaufspreis aus dem Inventar" : undefined)}
              {!r?.consumable && field("residualPct", "Restwert am Ende (%)", numText(s.residualPct))}
              {!r?.consumable && field("lifeYears", "Erwartete Betriebszeit (Jahre)", numText(s.lifeYears))}
              {!r?.consumable && field("daysPerYear", "Vermietete Tage pro Jahr", numText(s.daysPerYear), actual.days > 0 ? `letzte 12 Monate laut Jobs: ${days1(actual.days)} je Stück` : undefined)}
            </div>
          </section>
          {!r?.consumable && (
            <section className="rounded-xl border border-neutral-700 p-4">
              <h2 className="mb-3 font-semibold">Kosten pro Jahr</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {running("care", "Pflege, Reinigung (€)", `Vorschlag: ${pctText(k.carePct)} vom Neupreis`)}
                {running("maintenance", "Wartung, Prüfung (€)", `Vorschlag: ${pctText(k.maintenancePct)} vom Neupreis`)}
                {running("repair", "Reparatur (€)", actual.reports > 0 ? `letzte 12 Monate laut Schadensmeldungen: ${eur(actual.repair)} je Stück` : `Vorschlag: ${pctText(k.repairPct)} vom Neupreis`)}
                {running("other", "Versicherung, Lager, Sonstiges (€)", `Vorschlag: ${pctText(k.otherPct)} vom Neupreis`)}
              </div>
            </section>
          )}
          <section className="rounded-xl border border-neutral-700 p-4">
            <h2 className="mb-3 font-semibold">Gewinn und Preis</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {field("profitPct", "Gewinnaufschlag (%)", numText(s.profitPct))}
              <Num label="Dein Mietpreis je Tag (€)" value={own} onChange={setOwn} placeholder={r ? numText(r.suggested) : ""} hint="leer = Vorschlag" />
              <input type="hidden" name="price" value={numText(price)} />
            </div>
          </section>
        </div>
        <div className="space-y-4">
          {!r || !res || price == null ? (
            <Hint>Trag den Neupreis ein, dann erscheint hier sofort der nötige Mietpreis.</Hint>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <Stat label="Nötiger Mietpreis je Tag" value={eur(r.suggested)} note={`genau ${eur(r.exact)}, aufgerundet`} tone="main" />
                <Stat label={own ? "Bleibt bei deinem Preis" : "Bleibt je Miettag übrig"} value={eur(res.profit)} note={`${pctText(res.marginPct)} vom Umsatz, ${eur(res.profitYear)} im Jahr`} tone={res.profit < 0 ? "bad" : "good"} />
              </div>
              <section className="rounded-xl border border-neutral-700 p-4 text-sm">
                <h2 className="mb-2 font-semibold">So kommt der Preis zustande</h2>
                {r.consumable ? <Row label="Verbrauch je Einsatz" value={r.newPrice} note="Verbrauchsmaterial ist nach einem Einsatz aufgebraucht" /> : <>
                  <Row label="Wertverlust pro Jahr" value={r.depreciation} />
                  <Row label="Laufende Kosten pro Jahr" value={r.running - r.subs} />
                  {r.subs > 0 && <Row label="Abos pro Jahr" value={r.subs} />}
                  {r.usage > 0 && <Row label="Zusätzlich je Vermietung" value={r.usage} note="Kosten je Vermietungstag und je Einsatz, auf einen Miettag gerechnet" />}
                </>}
                <Row label={`Kosten je Miettag`} value={r.costPerDay} note={r.consumable ? `geteilt durch die übliche Mietdauer von ${days1(rules.general.avgDays)} Tagen` : `Jahreskosten geteilt durch ${days1(r.daysPerYear)} Tage${r.usage > 0 ? ", plus Kosten je Vermietung" : ""}`} strong />
                <Row label="Mit Gewinnaufschlag" value={r.target} />
                <Row label="Ausgleich Mietstaffel" value={r.exact - r.target} note={`Bei üblicher Mietdauer (${days1(rules.general.avgDays)} Tage) kommen je Tag im Schnitt nur ${pctText(r.share * 100)} vom Listenpreis herein.`} />
                <Row label="Nötiger Mietpreis je Tag" value={r.exact} strong />
              </section>
              <section className="rounded-xl border border-neutral-700 p-4 text-sm">
                <h2 className="mb-2 font-semibold">Einordnung</h2>
                {!r.consumable && <Row label="Neupreis wieder eingespielt nach" value={res.paybackDays == null ? "nie" : `${res.paybackDays} Miettagen`} note={`geplant sind ${days1(r.totalDays)} Miettage über die ganze Betriebszeit`} tone={res.paybackDays == null || res.paybackDays > r.totalDays ? "bad" : undefined} />}
                <Row label="Mietpreis im Verhältnis zum Neupreis" value={pctText((price / r.newPrice) * 100)} />
                {now && <Row label={`Aktueller Mietpreis ${eur(article.rentalPrice!)}`} value={now.profit} note="bleibt damit je Miettag übrig" tone={now.profit < 0 ? "bad" : "good"} />}
              </section>
            </>
          )}
          {canSave && (
            <div className="flex flex-wrap gap-3">
              <button className="btn-primary !px-4 !py-2 text-sm">Kalkulation speichern</button>
              {canApply && price != null && <button name="apply" value="1" className="btn-ghost">Speichern und {eur(price)} als Mietpreis übernehmen</button>}
            </div>
          )}
        </div>
      </div>
    </form>
  );
}
