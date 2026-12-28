import type { ContentOptions } from "@/lib/docDesign";
import type { DocData, DocLine } from "@/lib/documents";
import { eur, lineSum } from "@/lib/labels";
import { cableList, sectionPacking, type PlanSection } from "@/lib/plan";
import { gross } from "@/lib/pricing";
import { RUNDOWN_KINDS } from "@/lib/show";

// Inhalte der Dokumente (Baustein „Inhalt“). Ohne Datenbank, damit auch die Vorschau im Editor sie zeigen kann.

const ALL: ContentOptions = { numbers: true, details: true, prices: true, weight: true };
const n = (x: number, d = 1) => x.toLocaleString("de-DE", { maximumFractionDigits: d });
const priceless = ["HEADING", "NOTE", "SUBTOTAL"];

export function Totals({ rows, total }: { rows: [string, number][]; total: [string, number] }) {
  return (
    <div className="ml-auto mt-4 w-64 space-y-1" data-keep>
      {rows.map(([l, v]) => <div key={l} className="flex justify-between"><span>{l}</span><span>{eur(v)}</span></div>)}
      <div className="doc-total flex justify-between border-t-2 border-black pt-1 font-bold"><span>{total[0]}</span><span>{eur(total[1])}</span></div>
    </div>
  );
}

export const docNet = (lines: DocLine[]) => lines.filter((l) => !priceless.includes(l.kind)).reduce((x, l) => x + lineSum(l), 0);

/** Positionen mit Gliederung, Zwischensummen und Gesamtsumme. */
type Line = { id: string; kind: string; level: number; name: string; description: string | null; quantity: number; unit: string; unitPrice: number; discount: number };
export function OfferTable({ items, vatRate, o = ALL }: { items: Line[]; vatRate: number; o?: ContentOptions }) {
  const net = items.reduce((n, i) => n + lineSum(i), 0);
  const vat = (net * vatRate) / 100;
  const hasDiscount = o.prices && items.some((i) => i.discount > 0);
  const cols = 3 + Number(o.numbers) + Number(o.prices) + Number(hasDiscount);
  return (
    <>
      <table className="w-full">
        <thead><tr className="border-b-2 border-black text-left">{o.numbers && <th className="py-1">Pos.</th>}<th className="py-1">Leistung</th><th className="text-right">Menge</th>{o.prices && <th className="text-right">Einzelpreis</th>}{hasDiscount && <th className="text-right">Rabatt</th>}<th className="text-right">{o.prices && "Gesamt"}</th></tr></thead>
        <tbody>
          {(() => {
            // Gliederung: Überschriften, Unterpositionen (eingerückt, Nummer 3.1), Zwischensummen
            let top = 0;
            let run = 0;
            const stack: string[] = [];
            const counts: number[] = [];
            return items.map((i) => {
              if (i.kind === "HEADING") return <tr key={i.id}><td colSpan={cols} className="pt-4 pb-1 font-bold">{i.name}</td></tr>;
              if (i.kind === "NOTE") return <tr key={i.id}>{o.numbers && <td />}<td colSpan={o.numbers ? cols - 1 : cols} className="py-1 text-xs italic text-neutral-600">{i.name}</td></tr>;
              if (i.kind === "SUBTOTAL") {
                const v = run;
                run = 0;
                return <tr key={i.id} className="border-b border-black"><td colSpan={cols - 1} className="py-1 text-right font-semibold">{i.name}</td><td className="text-right font-semibold">{eur(v)}</td></tr>;
              }
              run += lineSum(i);
              stack.length = i.level;
              counts.length = i.level + 1;
              counts[i.level] = (counts[i.level] ?? 0) + 1;
              if (i.level === 0) counts[0] = ++top;
              const no = [...stack, String(counts[i.level])].join(".");
              stack[i.level] = String(counts[i.level]);
              return (
                <tr key={i.id} className={`border-b border-neutral-300 align-top ${i.level ? "text-[12px] text-neutral-700" : ""}`}>
                  {o.numbers && <td className="py-1.5">{no}</td>}
                  <td className="py-1.5" style={{ paddingLeft: i.level * 16 }}>{i.name}{o.details && i.description && <div className="text-xs text-neutral-600">{i.description}</div>}</td>
                  <td className="py-1.5 text-right">{i.quantity.toLocaleString("de-DE")} {i.unit}</td>
                  {o.prices && <td className="py-1.5 text-right">{i.unitPrice ? eur(i.unitPrice) : "inkl."}</td>}
                  {hasDiscount && <td className="py-1.5 text-right">{i.discount ? `${i.discount.toLocaleString("de-DE")} %` : ""}</td>}
                  <td className="py-1.5 text-right">{!o.prices ? "" : i.discount >= 100 ? "rabattiert" : i.unitPrice ? eur(lineSum(i)) : ""}</td>
                </tr>
              );
            });
          })()}
        </tbody>
      </table>
      <Totals rows={[["Netto", net], [`MwSt. ${n(vatRate, 2)} %`, vat]]} total={["Gesamt", net + vat]} />
    </>
  );
}

/** Positionen von Anfrage, Auftragsbestätigung, Lieferschein und Zumietanfrage. */
export function DocLines({ lines, priced, physical, vatRate, o = ALL }: { lines: DocLine[]; priced: boolean; physical: boolean; vatRate: number; o?: ContentOptions }) {
  const net = docNet(lines);
  const prices = priced && o.prices;
  const weights = physical && o.weight;
  const hasDiscount = prices && lines.some((l) => (l.discount ?? 0) > 0);
  const cols = 2 + Number(o.numbers) + (priced ? 2 + Number(prices) + Number(hasDiscount) : Number(weights));
  return (
    <>
        <table className="w-full">
          <thead>
            <tr className="border-b-2 border-black text-left">
              {o.numbers && <th className="py-1">Nr.</th>}<th className="py-1">Bezeichnung</th><th className="text-right">Menge</th>
              {priced ? <><th className="text-right">Tage</th>{prices && <th className="text-right">Einzel</th>}{hasDiscount && <th className="text-right">Rabatt</th>}<th className="text-right">{prices && "Gesamt"}</th></> : weights ? <th className="text-right">Gewicht</th> : null}
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) =>
              l.kind === "HEADING" ? (
                <tr key={i}><td colSpan={cols} className="pt-3 font-bold">{l.name}</td></tr>
              ) : l.kind === "NOTE" ? (
                <tr key={i}><td colSpan={cols} className="py-1 text-xs italic text-neutral-600">{l.description || l.name}</td></tr>
              ) : l.kind === "SUBTOTAL" ? (
                priced ? <tr key={i} className="border-b border-black"><td colSpan={cols - 1} className="py-1 text-right font-semibold">{l.name || "Zwischensumme"}</td><td className="text-right font-semibold">{eur(lines.slice(0, i).reduce((x, p, j) => (j > lines.slice(0, i).map((q) => q.kind).lastIndexOf("SUBTOTAL") && !["HEADING", "NOTE", "SUBTOTAL"].includes(p.kind) ? x + lineSum(p) : x), 0))}</td></tr> : null
              ) : (
                <tr key={i} className="border-b border-neutral-300 align-top">
                  {o.numbers && <td className="py-1.5 font-mono text-xs">{l.number}</td>}
                  <td className="py-1.5" style={{ paddingLeft: (l.level ?? 0) * 16 }}>{(l.level ?? 0) > 0 && "└ "}{l.name}{o.details && l.description && <div className="text-xs text-neutral-600">{l.description}</div>}</td>
                  <td className="py-1.5 text-right">{n(l.quantity)} {l.unit}</td>
                  {priced ? (
                    <><td className="py-1.5 text-right">{n(l.days)}</td>{prices && <td className="py-1.5 text-right">{l.unitPrice ? eur(l.unitPrice) : "inkl."}</td>}{hasDiscount && <td className="py-1.5 text-right">{l.discount ? `${n(l.discount)} %` : ""}</td>}<td className="py-1.5 text-right">{!prices ? "" : (l.discount ?? 0) >= 100 ? "rabattiert" : l.unitPrice ? eur(lineSum(l)) : ""}</td></>
                    ) : weights ? (
                    <td className="py-1.5 text-right text-xs">{l.weightKg != null ? `${n(l.weightKg * l.quantity)} kg` : "–"}</td>
                  ) : null}
                </tr>
              ),
            )}
            {lines.length === 0 && <tr><td colSpan={cols} className="py-4 text-center text-neutral-500">Keine Positionen.</td></tr>}
          </tbody>
        </table>

      {priced && <Totals rows={[["Netto", net], [`MwSt. ${n(vatRate, 2)} %`, (net * vatRate) / 100]]} total={["Gesamt", net * (1 + vatRate / 100)]} />}
      {physical && o.weight && <Weights lines={lines} />}
    </>
  );
}

function Weights({ lines }: { lines: DocLine[] }) {
  const weight = lines.reduce((x, l) => x + (l.weightKg ?? 0) * l.quantity, 0);
  const volume = lines.reduce((x, l) => x + (l.volumeL ?? 0) * l.quantity, 0);
  const missing = lines.filter((l) => l.kind === "ARTICLE" && (l.weightKg == null || l.volumeL == null)).length;
  return (
    <div className="mt-5 flex gap-8 border-t-2 border-black pt-2 text-sm font-semibold" data-keep>
      <span>Gesamtgewicht ca. {n(weight)} kg</span>
      <span>Volumen ca. {n(volume / 1000, 2)} m³</span>
      {missing > 0 && <span className="font-normal text-neutral-500">({missing} Artikel ohne Gewicht/Maße)</span>}
    </div>
  );
}

/** Packliste: nach Kategorie gruppiert, zum Abhaken. */
export function PackList({ lines, o = ALL }: { lines: DocLine[]; o?: ContentOptions }) {
  const groups = new Map<string, DocLine[]>();
  for (const l of lines) groups.set(l.category, [...(groups.get(l.category) ?? []), l]);
  return (
    <>
      {[...groups].map(([cat, ls]) => (
          <div key={cat} className="mt-5 break-inside-avoid">
            <h2 className="border-b-2 border-black text-sm font-bold">{cat}</h2>
            <table className="w-full">
              <tbody>
                {ls.map((l, i) => (
                  <tr key={i} className="border-b border-neutral-300">
                    <td className="w-6 py-1"><span className="inline-block size-3.5 border border-black" /></td>
                    <td className="w-12 text-right font-semibold">{n(l.quantity)}×</td>
                    {o.numbers && <td className="pl-2 font-mono text-xs">{l.number}</td>}
                    <td className="pl-2" style={{ paddingLeft: 8 + (l.level ?? 0) * 16 }}>{(l.level ?? 0) > 0 && "└ "}{l.name}{l.bundle && <span className="ml-1 text-[10px] uppercase text-neutral-500">{l.fixed ? "feste Einheit" : "Set"}</span>}{l.rentIn && <span className="ml-1 rounded bg-black px-1 text-[10px] font-bold text-white">ZUMIETE</span>}{l.unit === "Pers." && l.description && <span className="ml-1 rounded border border-black px-1 text-[10px] uppercase">{l.description}</span>}</td>
                    <td className="text-xs text-neutral-600">{l.storage}</td>
                    {o.weight && <td className="text-right text-xs">{l.weightKg != null ? `${n(l.weightKg * l.quantity)} kg` : ""}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      {o.weight && <Weights lines={lines} />}
    </>
  );
}

export type InvoiceData = DocData & { basis?: number; deductions?: { number: number; date: string; net: number }[]; ref?: { number: number; net: number } };
type Invoice = { type: string; percent: number | null; net: number; vatRate: number; note: string | null };
/** Rechnung, Anzahlung, Schlussrechnung und Gutschrift. */
export function InvoiceTable({ inv, d }: { inv: Invoice; d: InvoiceData }) {
  const lines = d.lines.filter((l) => l.kind !== "SUBTOTAL");
  const hasDiscount = inv.type !== "ANZAHLUNG" && inv.type !== "GUTSCHRIFT" && lines.some((l) => (l.discount ?? 0) > 0);
  const cols = hasDiscount ? 6 : 5;
  const credit = inv.type === "GUTSCHRIFT";
  const total = gross(inv);
  return (
    <>
        <table className="w-full">
          <thead><tr className="border-b-2 border-black text-left"><th className="py-1">Leistung</th><th className="text-right">Menge</th><th className="text-right">Faktor</th><th className="text-right">Einzel</th>{hasDiscount && <th className="text-right">Rabatt</th>}<th className="text-right">Gesamt</th></tr></thead>
          <tbody>
            {inv.type === "ANZAHLUNG" || credit ? (
              <tr className="border-b border-neutral-300">
                <td className="py-1.5" colSpan={cols - 1}>{inv.type === "ANZAHLUNG" ? `Anzahlung ${n(inv.percent ?? 0, 2)} % auf Auftragssumme ${eur(d.basis ?? 0)} netto – ${d.job.eventName}` : `Gutschrift zu Rechnung R-${d.ref?.number}${inv.note ? ` – ${inv.note}` : ""}`}</td>
                <td className="py-1.5 text-right">{eur(inv.net)}</td>
              </tr>
            ) : (
              lines.map((l, i) =>
                l.kind === "HEADING" ? <tr key={i}><td colSpan={cols} className="pt-3 font-bold">{l.name}</td></tr>
                : l.kind === "NOTE" ? <tr key={i}><td colSpan={cols} className="py-1 text-xs italic text-neutral-600">{l.description || l.name}</td></tr>
                : (
                  <tr key={i} className="border-b border-neutral-300 align-top">
                    <td className="py-1.5" style={{ paddingLeft: (l.level ?? 0) * 16 }}>{l.name}{l.description && <div className="text-xs text-neutral-600">{l.description}</div>}</td>
                    <td className="py-1.5 text-right">{n(l.quantity, 2)} {l.unit}</td>
                    <td className="py-1.5 text-right">{n(l.days, 2)}</td>
                    <td className="py-1.5 text-right">{l.unitPrice ? eur(l.unitPrice) : "inkl."}</td>
                    {hasDiscount && <td className="py-1.5 text-right">{l.discount ? `${n(l.discount, 2)} %` : ""}</td>}
                    <td className="py-1.5 text-right">{(l.discount ?? 0) >= 100 ? "rabattiert" : l.unitPrice ? eur(lineSum(l)) : ""}</td>
                  </tr>
                ),
              )
            )}
            {inv.type === "SCHLUSS" && (d.deductions ?? []).map((x) => (
              <tr key={x.number} className="border-b border-neutral-300"><td colSpan={cols - 1} className="py-1.5">abzüglich Anzahlung R-{x.number} vom {new Date(x.date).toLocaleDateString("de-DE")}</td><td className="py-1.5 text-right">−{eur(x.net)}</td></tr>
            ))}
          </tbody>
        </table>
      <Totals rows={[["Netto", inv.net], [`MwSt. ${n(inv.vatRate, 2)} %`, total - inv.net]]} total={[credit ? "Gutschrift" : "Rechnungsbetrag", total]} />
    </>
  );
}

export type ReportData = { views: number | null; peak: number | null; text: string | null; links: string | null; rundown: { id: string; time: string | null; title: string; kind: string }[] };
export function ReportBody({ r }: { r: ReportData }) {
  const v = (x: number | null) => (x != null ? x.toLocaleString("de-DE") : "–");
  return (
    <>
      <div className="grid grid-cols-2 gap-4" data-keep>
        <div className="rounded border-2 border-black p-4 text-center"><div className="text-3xl font-bold">{v(r.views)}</div><div className="text-sm">Aufrufe gesamt</div></div>
        <div className="rounded border-2 border-black p-4 text-center"><div className="text-3xl font-bold">{v(r.peak)}</div><div className="text-sm">Zuschauer gleichzeitig (Spitze)</div></div>
      </div>
      {r.text && <><h2 className="mt-6 border-b-2 border-black font-bold">Highlights</h2><p className="mt-2 whitespace-pre-line">{r.text}</p></>}
      {r.links && <><h2 className="mt-6 border-b-2 border-black font-bold">Aufzeichnung & Links</h2><ul className="mt-2 list-disc pl-5">{r.links.split("\n").filter((x) => x.trim()).map((l) => <li key={l} className="break-all">{l.trim()}</li>)}</ul></>}
      {r.rundown.length > 0 && (
        <>
          <h2 className="mt-6 border-b-2 border-black font-bold">Übertragen</h2>
          <ul className="mt-2 columns-2 text-sm">{r.rundown.filter((x) => x.kind !== "PAUSE").map((x) => <li key={x.id}>{x.time ? `${x.time} ` : ""}{x.title} <span className="text-neutral-500">({RUNDOWN_KINDS[x.kind]?.label})</span></li>)}</ul>
        </>
      )}
    </>
  );
}

export type CheckData = { id: string; at: string; by: string; connection: string | null; uploadMbps: number | null; downloadMbps: number | null; pingMs: number | null; notes: string | null; items: { label: string; ok: boolean }[] };
export function ProtocolBody({ checks }: { checks: CheckData[] }) {
  if (!checks.length) return <p>Noch keine Prüfung erfasst.</p>;
  return (
    <div className="space-y-5">
      {checks.map((c) => (
        <div key={c.id} className="break-inside-avoid">
          <h2 className="border-b-2 border-black font-bold">Prüfung {c.at} · {c.by}</h2>
          <div className="mt-2 grid grid-cols-4 gap-2 text-sm" data-keep>
            <div><div className="text-xs text-neutral-500">Verbindung</div>{c.connection ?? "–"}</div>
            <div><div className="text-xs text-neutral-500">Upload</div>{c.uploadMbps != null ? `${c.uploadMbps} Mbit/s` : "–"}</div>
            <div><div className="text-xs text-neutral-500">Download</div>{c.downloadMbps != null ? `${c.downloadMbps} Mbit/s` : "–"}</div>
            <div><div className="text-xs text-neutral-500">Ping</div>{c.pingMs != null ? `${c.pingMs} ms` : "–"}</div>
          </div>
          <table className="mt-2 w-full text-sm"><tbody>{c.items.map((x) => <tr key={x.label} className="border-b border-neutral-300"><td className="py-1">{x.label}</td><td className="w-24 text-right font-semibold">{x.ok ? "✓ in Ordnung" : "✗ offen"}</td></tr>)}</tbody></table>
          {c.notes && <p className="mt-2 whitespace-pre-line text-sm">Bemerkungen: {c.notes}</p>}
        </div>
      ))}
    </div>
  );
}

export type RundownRow = { id: string; day: string; time: string | null; title: string; note: string | null; kind: string; durationMin: number | null };
/** Sendeablauf, groß für die Regie. day ist JJJJ-MM-TT oder leer. */
export function RundownBody({ rows }: { rows: RundownRow[] }) {
  if (!rows.length) return <p>Noch kein Ablauf hinterlegt.</p>;
  return (
    <div className="space-y-6">
      {[...new Set(rows.map((r) => r.day))].map((d) => (
        <div key={d}>
          {d && <h2 className="border-b-2 border-black text-lg font-bold">{new Date(d).toLocaleDateString("de-DE", { weekday: "long", day: "2-digit", month: "long", year: "numeric", timeZone: "UTC" })}</h2>}
          <table className="w-full text-base">
            <tbody>
              {rows.filter((r) => r.day === d).map((r) => (
                <tr key={r.id} className="border-b border-neutral-300 align-top">
                  <td className="w-20 py-2 font-mono text-lg font-bold">{r.time ?? ""}</td>
                  <td className="w-3 py-2"><span className="block h-6 w-2" style={{ background: RUNDOWN_KINDS[r.kind]?.color }} /></td>
                  <td className="py-2 pl-2"><div className="text-lg font-semibold">{r.title}</div>{r.note && <div className="text-sm">{r.note}</div>}</td>
                  <td className="w-36 py-2 text-right text-sm">{RUNDOWN_KINDS[r.kind]?.label}{r.durationMin ? <div>{r.durationMin} min</div> : null}</td>
                  <td className="w-8 py-2 text-right">☐</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

export type MaterialRow = { id: string; quantity: number; name: string; number?: string | null; note?: string | null; storage?: string | null; rentIn?: boolean; open?: boolean; place?: string | null };
/** Packliste aus dem laufenden Job. */
export function MaterialBody({ groups }: { groups: [string, MaterialRow[]][] }) {
  return (
    <div className="space-y-6">
      {groups.map(([cat, items]) => (
        <div key={cat}>
          <h2 className="border-b border-black font-semibold">{cat}</h2>
          <table className="w-full text-sm">
            <tbody>
              {items.map((m) => (
                <tr key={m.id} className="border-b border-neutral-300">
                  <td className="w-8 py-1">☐</td>
                  <td className="w-14 py-1 text-right pr-3">{m.quantity.toLocaleString("de-DE")}×</td>
                  <td className="w-14 py-1 font-mono text-xs text-neutral-500">{m.number ?? ""}</td>
                  <td className="py-1">{m.name}{m.note ? <span className="text-neutral-600"> – {m.note}</span> : null}{m.rentIn ? <span className="ml-2 rounded border border-black px-1 text-[10px]">ZUMIETE</span> : null}{m.open ? <span className="ml-2 rounded border border-black px-1 text-[10px]">GERÄT NOCH OFFEN</span> : null}{m.place ? <div className="text-xs font-semibold">{m.place}</div> : null}</td>
                  <td className="py-1 text-right text-xs text-neutral-500">{m.storage ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

export function CableBody({ cables }: { cables: ReturnType<typeof cableList> }) {
  return (
    <>
          <table className="w-full">
            <thead>
              <tr className="border-b-2 border-black text-left">
                <th className="py-1">Label</th><th>Art</th><th>Von</th><th>Nach</th><th className="text-right">Länge</th><th className="pl-3">Kabel aus Inventar</th><th>Abschnitt</th>
              </tr>
            </thead>
            <tbody>
              {cables.map((c) => (
                <tr key={c.line.id} className="border-b border-neutral-300 align-top">
                  <td className="py-1.5 font-mono font-bold">{c.label}</td>
                  <td className="py-1.5"><span className="mr-1 inline-block h-1 w-4 align-middle" style={{ background: c.line.color }} />{c.type}</td>
                  <td className="py-1.5">{c.from}</td>
                  <td className="py-1.5 pr-2">{c.to}</td>
                  <td className="py-1.5 text-right whitespace-nowrap">{c.meters != null ? `${c.meters} m` : "–"}</td>
                  <td className="py-1.5 pl-3">{c.article ? <>{c.article.number} {c.article.name}{c.suggested && <span className="text-neutral-500"> (Vorschlag)</span>}</> : <span className="text-neutral-500">kein passendes</span>}</td>
                  <td className="py-1.5">{c.section && <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-full" style={{ background: c.section.color }} />{c.section.name}</span>}</td>
                </tr>
              ))}
              {cables.length === 0 && <tr><td colSpan={7} className="py-4 text-center text-neutral-500">Im Plan sind noch keine Kabel gezeichnet.</td></tr>}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-neutral-600">
            Länge aus dem Plan gemessen und aufgerundet (±1 m), sofern ein Maßstab gesetzt ist; feste Längen haben Vorrang. Gesamt: {cables.reduce((n, c) => n + (c.meters ?? 0), 0)} m in {cables.length} Kabeln.
          </p>
    </>
  );
}

export type PlanSectionRows = PlanSection & { kg: number; rows: (NonNullable<ReturnType<ReturnType<typeof sectionPacking>["get"]>>[number] & { storage: string | null })[] };
/** Packliste je Abschnitt des Aufbauplans. */
export function SectionBody({ sections }: { sections: PlanSectionRows[] }) {
  if (!sections.length) return <p className="text-neutral-500">Im Plan sind noch keine Geräte oder Kabel hinterlegt. Klicke ein Symbol an und trage unter „Geräte an dieser Position“ ein, was dort steht.</p>;
  return (
    <div className="space-y-6">
      {sections.map((sec) => (
            <div key={sec.id} >
              <h2 className="flex items-center gap-2 border-b-2 border-black text-sm font-bold"><span className="size-3 rounded-full" style={{ background: sec.color }} />{sec.name}<span className="ml-auto font-normal text-neutral-600">{sec.kg ? `ca. ${sec.kg.toLocaleString("de-DE", { maximumFractionDigits: 1 })} kg` : ""}</span></h2>
              <table className="w-full">
                <tbody>
                  {sec.rows.map((r) => (
                    <tr key={r.key} className="border-b border-neutral-300">
                      <td className="w-6 py-1"><span className="inline-block size-3.5 border border-black" /></td>
                      <td className="w-12 text-right font-semibold">{r.qty}×</td>
                      <td className="w-14 pl-2 font-mono text-xs">{r.number}</td>
                      <td className="pl-2">{r.name}</td>
                      <td className="text-xs text-neutral-600">{r.storage}</td>
                      <td className="text-right text-xs text-neutral-600">{r.source.join(", ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
      ))}
    </div>
  );
}
