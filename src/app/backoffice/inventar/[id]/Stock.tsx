import Link from "next/link";
import type { InventoryUnit, StockMovement } from "@prisma/client";
import { eur, UNIT_STATUS } from "@/lib/labels";
import type { StockLevel } from "@/lib/stock";
import { MOVEMENT, purchases } from "@/lib/tracking";
import { addDevices, bookStock, deleteUnit, saveUnit, setTracking } from "../../lager-actions";
import { Card, Fold, L, NewTitle, SaveButton } from "../../ui";

type Place = { id: string; name: string };
type Props = {
  article: { id: string; unit: string; tracking: string; quantity: number; units: InventoryUnit[]; movements: StockMovement[] };
  level: StockLevel;
  fixed: boolean;
  sites: Place[];
  people: Place[];
  at: Map<string, number> | undefined; // Verteilung auf Lagerorte
  readOnly: boolean;
  error?: string;
};
const iso = (d: Date | null | undefined) => d?.toISOString().slice(0, 10) ?? "";
const day = (d: Date) => d.toLocaleDateString("de-DE", { timeZone: "UTC" });
const today = () => new Date().toISOString().slice(0, 10);

/** Bestand eines Artikels: Liste der Geräte oder Zu- und Abgänge der Menge. */
export function Stock({ article: a, level, fixed, sites, people, at, readOnly, error }: Props) {
  const single = a.tracking === "EINZEL";
  const bought = purchases(a);
  const places = (
    <>
      {sites.length > 0 && <optgroup label="Lagerort">{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>}
      <optgroup label="Bei Person">{people.map((p) => <option key={p.id} value={`u:${p.id}`}>{p.name}</option>)}</optgroup>
    </>
  );
  const facts = [
    level.owned !== level.total && `${level.owned} einsatzbereit`,
    level.broken > 0 && `${level.broken} defekt oder in Reparatur`,
    level.tied > 0 && `${level.tied} fest in Einheiten`,
    level.held > 0 && `${level.held} bei Personen`,
    level.have !== level.owned && `${level.have} frei buchbar`,
  ].filter(Boolean);
  return (
    <>
      <div id="bestand" className="flex flex-wrap items-end justify-between gap-2 pt-4">
        <h2 className="text-lg font-semibold">Bestand</h2>
        <Link href={`/backoffice/inventar/etiketten?artikel=${a.id}`} target="_blank" className="btn-ghost !py-1.5 text-sm">🏷 QR-Etiketten drucken</Link>
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-800 bg-red-950/40 px-3 py-2 text-sm text-red-200">{error}</p>}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-2xl font-bold">{level.total} {a.unit}</div>
            {facts.length > 0 && <div className="text-sm text-neutral-400">{facts.join(" · ")}</div>}
            {bought.count > 0 && <div className="mt-1 text-sm text-neutral-400">{single ? "Kaufpreise" : "Zugekauft"} netto {eur(bought.sum)}, im Schnitt {eur(bought.average!)} je Stück{single && bought.count < level.total && <span className="text-amber-300"> (bei {level.total - bought.count} fehlt der Preis)</span>}</div>}
          </div>
          <div className="max-w-md text-sm">
            <span className="text-neutral-400">{single ? "Einzeln geführt: Jedes Gerät hat eigene Seriennummer, Kaufpreis und Kaufdatum." : "Als Menge geführt: Es zählt nur die Stückzahl, z. B. bei Kabeln."}</span>
            {!readOnly && (
              <form action={setTracking} className="mt-1">
                <input type="hidden" name="articleId" value={a.id} />
                <button name="tracking" value={single ? "MENGE" : "EINZEL"} className="text-amber-400 hover:underline">{single ? "Auf Menge umstellen" : "Auf einzelne Geräte mit Seriennummer umstellen"}</button>
              </form>
            )}
          </div>
        </div>
      </Card>
      {single ? <Units a={a} sites={sites} people={people} places={places} at={at} fixed={fixed} readOnly={readOnly} /> : <Quantity a={a} level={level} sites={sites} at={at} readOnly={readOnly} />}
    </>
  );
}

function Units({ a, sites, people, places, at, fixed, readOnly }: Pick<Props, "sites" | "people" | "at" | "fixed" | "readOnly"> & { a: Props["article"]; places: React.ReactNode }) {
  const name = new Map([...sites.map((s) => [s.id, s.name] as const), ...people.map((p) => [p.id, `bei ${p.name}`] as const)]);
  const off = at && sites.some((s) => (at.get(s.id) ?? 0) !== a.units.filter((u) => u.siteId === s.id).length);
  // Ausgemusterte ans Ende
  const units = [...a.units].sort((x, y) => Number(x.status === "AUSGEMUSTERT") - Number(y.status === "AUSGEMUSTERT"));
  return (
    <>
      {fixed && <p className="text-sm text-sky-200/80">Ist ein Teil im Koffer defekt, setze hier den Koffer auf „defekt“ und nicht das Teil. So zählt der Ausfall nur einmal.</p>}
      {off && <p className="text-sm text-amber-300">Die Lagerorte an den Geräten passen nicht zur Verteilung unter „Lagerorte“. Gerechnet wird mit der Verteilung.</p>}
      <div className="space-y-2">
        {units.map((u, n) => (
          <Fold key={u.id} muted={u.status === "AUSGEMUSTERT"} title={u.serial ? `SN ${u.serial}` : u.inventoryNo ? u.inventoryNo : `Gerät ${n + 1}`} meta={<>
            {!u.serial && <span className="mr-2 text-amber-300">Seriennummer fehlt</span>}
            {[
              u.serial && u.inventoryNo,
              u.purchaseDate && `gekauft ${day(u.purchaseDate)}`,
              u.purchasePrice != null && eur(u.purchasePrice),
              name.get(u.holderId ?? u.siteId ?? ""),
            ].filter(Boolean).join(" · ")}
            {u.status !== "OK" && <span className={`ml-2 rounded px-1.5 text-xs ${u.status === "DEFEKT" || u.status === "REPARATUR" ? "bg-red-900/60 text-red-300" : "bg-neutral-800"}`}>{UNIT_STATUS[u.status]}</span>}
          </>}>
            <form action={saveUnit} className="grid gap-3 sm:grid-cols-4">
              <input type="hidden" name="id" value={u.id} />
              <input type="hidden" name="articleId" value={a.id} />
              <L label="Seriennummer"><input name="serial" defaultValue={u.serial ?? ""} className="input" /></L>
              <L label="Inventar-Nr."><input name="inventoryNo" defaultValue={u.inventoryNo ?? ""} className="input" /></L>
              <L label="Kaufdatum"><input name="purchaseDate" type="date" defaultValue={iso(u.purchaseDate)} className="input" /></L>
              <L label="Kaufpreis netto (€)"><input name="purchasePrice" type="number" min={0} step="0.01" defaultValue={u.purchasePrice ?? ""} className="input" /></L>
              <L label="Status"><select name="status" defaultValue={u.status} className="input">{Object.entries(UNIT_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
              <L label="Liegt"><select name="place" defaultValue={u.holderId ? `u:${u.holderId}` : (u.siteId ?? "")} className="input"><option value="">–</option>{places}</select></L>
              <L label="Scan-Code (optional)"><input name="code" defaultValue={u.code ?? ""} placeholder="leer = eigener QR" className="input" /></L>
              <L label="Laufzeit (Std.)"><input name="hours" type="number" step="0.5" defaultValue={u.hours} className="input" /></L>
              <L label="Notiz" className="sm:col-span-3"><input name="note" defaultValue={u.note ?? ""} className="input" /></L>
              {!readOnly && <div className="flex items-end"><SaveButton /></div>}
            </form>
            {!readOnly && (
              <form action={deleteUnit} className="mt-3 text-xs text-neutral-500">
                <input type="hidden" name="id" value={u.id} />
                Verkauft oder verschrottet? Status auf „ausgemustert“ setzen, dann bleibt die Geschichte erhalten. Nur falsch angelegt? <button className="text-red-400 hover:underline">Gerät löschen</button>
              </form>
            )}
          </Fold>
        ))}
      </div>
      {!readOnly && (
        <Card>
          <NewTitle>Geräte dazunehmen</NewTitle>
          <form action={addDevices} className="grid gap-3 sm:grid-cols-4">
            <input type="hidden" name="articleId" value={a.id} />
            <L label="Seriennummern (eine je Zeile)" className="sm:col-span-2 sm:row-span-2"><textarea name="serials" rows={4} className="input" /></L>
            <L label="Anzahl (falls ohne Seriennummer)"><input name="count" type="number" min={1} placeholder="1" className="input" /></L>
            <L label="Kaufdatum"><input name="purchaseDate" type="date" className="input" /></L>
            <L label="Kaufpreis netto je Gerät (€)"><input name="purchasePrice" type="number" min={0} step="0.01" className="input" /></L>
            <L label="Liegt"><select name="place" className="input"><option value="">–</option>{places}</select></L>
            <L label="Notiz" className="sm:col-span-3"><input name="note" className="input" /></L>
            <div className="flex items-end"><SaveButton label="Dazunehmen" /></div>
          </form>
        </Card>
      )}
    </>
  );
}

function Quantity({ a, level, sites, at, readOnly }: Pick<Props, "level" | "sites" | "at" | "readOnly"> & { a: Props["article"] }) {
  const start = a.quantity - a.movements.reduce((n, m) => n + m.quantity, 0);
  const retired = a.quantity - level.total;
  const site = sites.length > 0 && <L label="Lagerort"><select name="siteId" className="input"><option value="">{at ? "nicht verteilt" : "–"}</option>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}{at ? ` (${at.get(s.id) ?? 0})` : ""}</option>)}</select></L>;
  return (
    <>
      {!readOnly && (
        <div className="grid gap-3 lg:grid-cols-3">
          <Card>
            <NewTitle>＋ Zugang</NewTitle>
            <form action={bookStock} className="grid grid-cols-2 gap-3">
              <input type="hidden" name="articleId" value={a.id} /><input type="hidden" name="type" value="ZUGANG" />
              <L label="Stück dazu"><input name="quantity" type="number" min={1} className="input" required /></L>
              <L label="Kaufpreis netto je Stück (€)"><input name="unitPrice" type="number" min={0} step="0.01" className="input" /></L>
              <L label="Datum"><input name="date" type="date" defaultValue={today()} className="input" /></L>
              {/* Erst wenn schon verteilt ist, sonst gälte der übrige Bestand als nirgends vorhanden */}
              {at && site}
              <L label="Notiz" className="col-span-2"><input name="note" className="input" /></L>
              <div><SaveButton label="Dazubuchen" /></div>
            </form>
          </Card>
          <Card>
            <NewTitle>－ Abgang</NewTitle>
            <form action={bookStock} className="grid grid-cols-2 gap-3">
              <input type="hidden" name="articleId" value={a.id} /><input type="hidden" name="type" value="ABGANG" />
              <L label="Stück weg"><input name="quantity" type="number" min={1} className="input" required /></L>
              <L label="Datum"><input name="date" type="date" defaultValue={today()} className="input" /></L>
              {at && site}
              <L label="Grund" className="col-span-2"><input name="note" placeholder="verloren, verkauft, kaputt …" className="input" /></L>
              <div><SaveButton label="Ausbuchen" /></div>
            </form>
          </Card>
          <Card>
            <NewTitle>Gezählt</NewTitle>
            <form action={bookStock} className="grid grid-cols-2 gap-3">
              <input type="hidden" name="articleId" value={a.id} /><input type="hidden" name="type" value="INVENTUR" />
              <L label="Wirklich vorhanden"><input name="quantity" type="number" min={0} defaultValue={level.total} className="input" required /></L>
              <L label="Datum"><input name="date" type="date" defaultValue={today()} className="input" /></L>
              <L label="Notiz" className="col-span-2"><input name="note" className="input" /></L>
              <div><SaveButton label="Bestand setzen" /></div>
            </form>
          </Card>
        </div>
      )}
      {(a.movements.length > 0 || retired > 0) && (
        <div className="overflow-x-auto rounded-xl border border-neutral-800">
          <table className="ff-cards w-full text-sm">
            <thead className="bg-neutral-900 text-left text-xs text-neutral-400"><tr><th className="p-2">Datum</th><th className="p-2">Buchung</th><th className="p-2 text-right">Stück</th><th className="p-2 text-right">Preis je Stück</th><th className="p-2">Notiz</th><th className="p-2">Von</th></tr></thead>
            <tbody>
              {retired > 0 && <tr className="border-t border-neutral-800"><td className="p-2">–</td><td className="ff-main p-2">Ausgemustert über Schadensmeldungen</td><td className="p-2 text-right">−{retired}</td><td /><td /><td /></tr>}
              {a.movements.map((m) => (
                <tr key={m.id} className="border-t border-neutral-800">
                  <td className="p-2">{day(m.date)}</td>
                  <td className="ff-main p-2">{MOVEMENT[m.type] ?? m.type}</td>
                  <td className="p-2 text-right tabular-nums">{m.quantity > 0 ? "+" : m.quantity < 0 ? "−" : "±"}{Math.abs(m.quantity)}</td>
                  <td className="p-2 text-right">{m.unitPrice != null ? eur(m.unitPrice) : "–"}</td>
                  <td className="p-2 text-neutral-400">{m.note ?? "–"}</td>
                  <td className="p-2 text-neutral-400">{m.by}</td>
                </tr>
              ))}
              <tr className="border-t border-neutral-800 text-neutral-500"><td className="p-2">–</td><td className="ff-main p-2">Anfangsbestand</td><td className="p-2 text-right tabular-nums">{start}</td><td /><td /><td /></tr>
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
