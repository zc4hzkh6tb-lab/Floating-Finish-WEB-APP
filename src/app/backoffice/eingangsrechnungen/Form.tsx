"use client";

import { useEffect, useState } from "react";
import { eur } from "@/lib/labels";
import { PURCHASE_CATS, netOf, parseAmount, vatOf, type LineInput, type Planned, type PurchaseCat } from "@/lib/purchases";
import { plannedForJob, savePurchase } from "../purchase-actions";
import { L } from "../ui";

type Option = { id: string; label: string };
type Row = Omit<LineInput, "net" | "quantity" | "vatRate"> & { key: number; net: string; gross: string; quantity: string; vatRate: string };
type Plan = Planned & { taken: number | null };
export type Head = { id: string; status: string; supplierName: string; invoiceNo: string; date: string; dueDate: string; vat: number | null; note: string };

const de = (n: number) => n.toFixed(2).replace(".", ",");
const rate = (r: { vatRate: string }) => parseAmount(r.vatRate) ?? 0;
const grossOf = (net: string, vat: string) => { const n = parseAmount(net); return n === null ? "" : de(n * (1 + (parseAmount(vat) ?? 0) / 100)); };
const toRow = (l: LineInput, key: number): Row => ({ ...l, key, net: de(l.net), gross: grossOf(de(l.net), String(l.vatRate)), quantity: String(l.quantity).replace(".", ","), vatRate: String(l.vatRate).replace(".", ",") });
const EMPTY: LineInput = { name: "", quantity: 1, net: 0, vatRate: 19, category: "SONSTIGES", bookingId: null, articleId: null, covers: [] };

export function PurchaseForm({ head, lines, jobs, articles, suppliers, readOnly }: { head: Head; lines: LineInput[]; jobs: Option[]; articles: Option[]; suppliers: string[]; readOnly: boolean }) {
  const [rows, setRows] = useState<Row[]>(() => (lines.length ? lines.map(toRow) : [{ ...toRow(EMPTY, 0), net: "", gross: "" }]));
  const [supplier, setSupplier] = useState(head.supplierName);
  const auto = vatOf(lines);
  // Steuer laut Beleg, solange die Zeilen unverändert sind. Danach rechnet das Formular selbst.
  const [vat, setVat] = useState<string | null>(head.vat !== null && Math.abs(head.vat - auto) > 0.004 ? de(head.vat) : null);
  const [plans, setPlans] = useState<Record<string, Plan[]>>({});

  const jobIds = [...new Set(rows.flatMap((r) => r.bookingId ?? []))].sort().join();
  useEffect(() => {
    for (const id of jobIds.split(",").filter((x) => x && !plans[x])) void plannedForJob(id, head.id).then((p) => setPlans((o) => ({ ...o, [id]: p })));
  }, [jobIds, head.id, plans]);

  const patch = (key: number, p: Partial<Row>, money = false) => { setRows((l) => l.map((r) => (r.key === key ? { ...r, ...p } : r))); if (money) setVat(null); };
  const parsed: LineInput[] = rows.map(({ key: _, gross: __, ...r }) => { void _; void __; return { ...r, net: parseAmount(r.net) ?? 0, quantity: parseAmount(r.quantity) ?? 1, vatRate: rate(r) }; });
  const net = netOf(parsed);
  const tax = vat !== null ? parseAmount(vat) ?? 0 : vatOf(parsed);
  const isNew = !!supplier.trim() && !suppliers.some((s) => s.toLowerCase() === supplier.trim().toLowerCase());

  /** Job gewählt: passende geplante Kosten gleich ankreuzen, wenn es genau eine Möglichkeit gibt. */
  async function pickJob(r: Row, bookingId: string | null) {
    patch(r.key, { bookingId, covers: [] });
    if (!bookingId) return;
    const plan = plans[bookingId] ?? (await plannedForJob(bookingId, head.id));
    setPlans((o) => ({ ...o, [bookingId]: plan }));
    const used = new Set(rows.filter((x) => x.key !== r.key).flatMap((x) => x.covers));
    const free = plan.filter((p) => p.taken === null && !used.has(p.key));
    const who = supplier.trim().toLowerCase();
    const byName = free.filter((p) => p.who && who.length > 3 && (who.includes(p.who.toLowerCase()) || p.who.toLowerCase().includes(who)));
    const byCat = free.filter((p) => p.category === r.category);
    const hit = byName.length ? byName : byCat.length === 1 ? byCat : [];
    if (hit.length) patch(r.key, { covers: hit.map((p) => p.key) });
  }

  return (
    <form action={savePurchase} className="space-y-4">
      <input type="hidden" name="invoiceId" value={head.id} />
      <input type="hidden" name="lines" value={JSON.stringify(parsed)} />
      <input type="hidden" name="vat" value={vat ?? ""} />
      <fieldset disabled={readOnly} className="space-y-4">
        <div className="grid gap-3 rounded-xl border border-neutral-700 p-4 sm:grid-cols-2">
          <L label="Lieferant" className="sm:col-span-2">
            <input name="supplierName" value={supplier} onChange={(e) => setSupplier(e.target.value)} list="ff-lieferanten" required className="input" autoComplete="off" />
            <datalist id="ff-lieferanten">{suppliers.map((s) => <option key={s} value={s} />)}</datalist>
          </L>
          {isNew && <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="createSupplier" defaultChecked className="size-4 accent-amber-500" /> Als neuen Lieferanten in den Kontakten anlegen</label>}
          <L label="Rechnungsnummer"><input name="invoiceNo" defaultValue={head.invoiceNo} className="input" /></L>
          <L label="Rechnungsdatum"><input name="date" type="date" required defaultValue={head.date} className="input" /></L>
          <L label="Fällig am"><input name="dueDate" type="date" defaultValue={head.dueDate} className="input" /></L>
          <L label="Notiz"><input name="note" defaultValue={head.note} className="input" /></L>
        </div>

        {rows.map((r) => {
          const cat = PURCHASE_CATS[r.category];
          const plan = r.bookingId ? plans[r.bookingId] : undefined;
          const elsewhere = new Set(rows.filter((x) => x.key !== r.key).flatMap((x) => x.covers));
          return (
            <div key={r.key} className="grid grid-cols-2 gap-3 rounded-xl border border-neutral-800 p-4 sm:grid-cols-6">
              <L label="Bezeichnung" className="col-span-2 sm:col-span-4"><input value={r.name} onChange={(e) => patch(r.key, { name: e.target.value })} className="input" /></L>
              <L label="Kostenart" className="col-span-2">
                <select value={r.category} onChange={(e) => { const c = e.target.value as PurchaseCat; patch(r.key, { category: c, ...(PURCHASE_CATS[c].job ? {} : { bookingId: null, covers: [] }) }); }} className="input">
                  <optgroup label="Allgemein">{Object.entries(PURCHASE_CATS).filter(([, c]) => !c.job).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}</optgroup>
                  <optgroup label="Kann zu einem Job gehören">{Object.entries(PURCHASE_CATS).filter(([, c]) => c.job).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}</optgroup>
                </select>
              </L>
              <L label="Menge"><input value={r.quantity} inputMode="decimal" onChange={(e) => patch(r.key, { quantity: e.target.value })} className="input" /></L>
              <L label="Netto €"><input value={r.net} inputMode="decimal" onChange={(e) => patch(r.key, { net: e.target.value, gross: grossOf(e.target.value, r.vatRate) }, true)} className="input" /></L>
              <L label="Steuer %"><input value={r.vatRate} inputMode="decimal" onChange={(e) => patch(r.key, { vatRate: e.target.value, gross: grossOf(r.net, e.target.value) }, true)} className="input" /></L>
              <L label="Brutto €"><input value={r.gross} inputMode="decimal" onChange={(e) => { const g = parseAmount(e.target.value); patch(r.key, { gross: e.target.value, net: g === null ? "" : de(g / (1 + rate(r) / 100)) }, true); }} className="input" /></L>
              {cat.job ? (
                <L label="Gehört zum Job" className="col-span-2">
                  <select value={r.bookingId ?? ""} onChange={(e) => void pickJob(r, e.target.value || null)} className="input"><option value="">kein Job (allgemeine Kosten)</option>{jobs.map((j) => <option key={j.id} value={j.id}>{j.label}</option>)}</select>
                </L>
              ) : (
                <L label="Artikel im Inventar" className="col-span-2">
                  <select value={r.articleId ?? ""} disabled={r.stocked} onChange={(e) => patch(r.key, { articleId: e.target.value || null })} className="input"><option value="">–</option>{articles.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select>
                </L>
              )}
              {plan && plan.length > 0 && (
                <fieldset className="col-span-2 rounded-lg bg-neutral-900 p-3 text-sm sm:col-span-6">
                  <legend className="sr-only">Geplante Kosten im Job</legend>
                  <p className="mb-2 text-xs text-neutral-400">Welche geplanten Kosten im Job sind damit abgerechnet? Angekreuzte zählen dort nicht mehr zusätzlich.</p>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {plan.map((p) => {
                      const locked = p.taken !== null || elsewhere.has(p.key);
                      return (
                        <label key={p.key} className={`flex items-center gap-2 ${locked ? "opacity-50" : ""}`}>
                          <input type="checkbox" disabled={locked} checked={r.covers.includes(p.key)} onChange={(e) => patch(r.key, { covers: e.target.checked ? [...r.covers, p.key] : r.covers.filter((c) => c !== p.key) })} className="size-4 shrink-0 accent-amber-500" />
                          <span className="min-w-0 flex-1 truncate">{p.label}{p.taken !== null && ` (in E-${p.taken})`}</span>
                          <span className="tabular-nums text-neutral-400">{eur(p.amount)}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}
              {rows.length > 1 && !readOnly && !r.stocked && <div className="col-span-2 sm:col-span-6"><button type="button" onClick={() => { setRows((l) => l.filter((x) => x.key !== r.key)); setVat(null); }} className="text-xs text-red-400">Zeile entfernen</button></div>}
            </div>
          );
        })}
        <div className="flex flex-wrap items-start justify-between gap-4">
          {!readOnly && <button type="button" onClick={() => setRows((l) => { const last = l.at(-1); return [...l, { ...toRow({ ...EMPTY, vatRate: last ? rate(last) : 19, category: last?.category ?? "SONSTIGES" }, Math.max(...l.map((x) => x.key)) + 1), net: "", gross: "" }]; })} className="btn-ghost">＋ Zeile</button>}
          <dl className="ml-auto grid grid-cols-[auto_auto] gap-x-6 gap-y-1 text-right text-sm tabular-nums">
            <dt className="text-neutral-400">Netto</dt><dd>{eur(net)}</dd>
            <dt className="text-neutral-400">Steuer</dt><dd>{eur(tax)}</dd>
            <dt className="font-semibold">Rechnungsbetrag</dt><dd className="font-semibold">{eur(net + tax)}</dd>
          </dl>
        </div>
      </fieldset>
      {!readOnly && (
        <div className="flex flex-wrap gap-2">
          {head.status === "PRUEFEN" ? (
            <>
              <button name="step" value="fertig" className="btn-primary">Geprüft, übernehmen</button>
              <button name="step" value="speichern" formNoValidate className="btn-ghost">Nur zwischenspeichern</button>
            </>
          ) : <button name="step" value="fertig" className="btn-primary">Änderungen speichern</button>}
        </div>
      )}
    </form>
  );
}
