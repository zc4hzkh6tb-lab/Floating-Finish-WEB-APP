import Link from "next/link";
import { COST_GROUPS, numText, rhythmLabel, yearly } from "@/lib/costing";
import { loadCatalog } from "@/lib/costingDb";
import { eur } from "@/lib/labels";
import { deleteArticleCost, saveArticleCost, saveArticleUse } from "../../materialkosten/actions";
import { CostFields } from "../../materialkosten/CostFields";
import { Card, Fold, L, SaveButton } from "../../ui";

/** Interne Kosten eines Artikels: Neupreis, laufende Kosten in eigenem Rhythmus und zugeordnete Abos. */
export async function Costs({ articleId, canEdit, seesPrices }: { articleId: string; canEdit: boolean; seesPrices: boolean }) {
  const catalog = await loadCatalog();
  const a = catalog.byId.get(articleId)!;
  const own = catalog.own.get(articleId)!;
  const lines = catalog.linesOf.get(articleId) ?? [];
  const costs = lines.filter((c) => c.type !== "ABO");
  const subs = lines.filter((c) => c.type === "ABO");
  const isSet = a.isBundle && a.bundleItems.length > 0;
  const rule = catalog.rules.kinds[a.kind];
  const perDay = own.annual / own.daysPerYear;
  const usage = own.perDay + own.perJob / catalog.rules.general.avgDays;
  const box = (label: string, value: number, note?: string) => <div><div className="text-xs text-neutral-400">{label}</div><div className="font-semibold tabular-nums">{eur(value)}</div>{note && <div className="text-xs text-neutral-500">{note}</div>}</div>;
  const fields = (c?: (typeof costs)[number]) => (
    <>
      <input type="hidden" name="articleId" value={articleId} />
      <L label="Bezeichnung"><input name="name" defaultValue={c?.name} placeholder="z. B. Service beim Hersteller, neue Akkus" className="input" /></L>
      <L label="Art"><select name="category" defaultValue={c?.category ?? "WARTUNG"} className="input">{COST_GROUPS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
      <CostFields c={c} unit="alle Stücke zusammen" rhythm="JAHR:1" />
      <L label="Notiz"><input name="note" defaultValue={c?.note ?? ""} className="input" /></L>
    </>
  );
  return (
    <>
      <h2 id="kosten" className="pt-4 text-lg font-semibold">Kosten (intern)</h2>
      <p className="text-sm text-neutral-400">{isSet ? "Hier steht nur, was für das Set selbst anfällt. Neupreis und Wartung der Teile trägst du bei den Teilen ein." : "Neupreis und alles, was das Gerät im Betrieb kostet. Der Kunde sieht davon nichts."} Die Beträge verteilen sich auf die erwarteten Vermietungen und erscheinen in den Finanzen der Jobs.</p>
      <Card>
        {!isSet && a.kind !== "VERBRAUCH" && (
          <form action={saveArticleUse} className="mb-4 grid gap-3 sm:grid-cols-4">
            <input type="hidden" name="articleId" value={articleId} />
            <L label="Neupreis je Stück (€)"><input name="newPrice" defaultValue={numText(a.costing?.newPrice)} placeholder={a.purchasePrice != null ? `${numText(a.purchasePrice)} (Einkaufspreis)` : "bitte eintragen"} inputMode="decimal" disabled={!canEdit} className="input" /></L>
            <L label="Betriebszeit (Jahre)"><input name="lifeYears" defaultValue={numText(a.costing?.lifeYears)} placeholder={`${numText(rule.lifeYears)} (Vorgabe)`} inputMode="decimal" disabled={!canEdit} className="input" /></L>
            <L label="Erwartete Miettage pro Jahr"><input name="daysPerYear" defaultValue={numText(a.costing?.daysPerYear)} placeholder={`${numText(rule.daysPerYear)} (Vorgabe)`} inputMode="decimal" disabled={!canEdit} className="input" /></L>
            {canEdit && <div className="flex items-end"><SaveButton /></div>}
          </form>
        )}
        <div className="grid grid-cols-2 gap-3 rounded-lg bg-neutral-900 p-3 text-sm lg:grid-cols-5">
          {box("Wertverlust pro Jahr", own.depreciation)}
          {box("Eingetragene Kosten pro Jahr", own.entered)}
          {box("Geschätzt pro Jahr", own.estimated, own.estimated > 0 ? "bis du eigene Werte einträgst" : undefined)}
          {box("Abos pro Jahr", own.subs)}
          {box("Kosten je Miettag", perDay + usage, `je Stück${own.consumable ? "" : ` bei ${numText(own.daysPerYear)} Miettagen im Jahr`}`)}
        </div>
      </Card>
      {costs.map((c) => {
        const y = yearly(c);
        const meta = `${eur(c.amount)} ${rhythmLabel(c)}, ${c.perPiece ? "je Stück" : "alle Stücke zusammen"}${y != null && !(c.per === "JAHR" && c.every === 1) ? `, das sind ${eur(y)} im Jahr` : ""}`;
        if (!canEdit) return <Card key={c.id}><span className="font-semibold">{c.name}</span> <span className="text-sm text-neutral-400">{meta}</span></Card>;
        return (
          <Fold key={c.id} title={c.name} meta={meta}>
            <form action={saveArticleCost} className="grid gap-3 sm:grid-cols-3">
              <input type="hidden" name="costId" value={c.id} />
              {fields(c)}
              <div><SaveButton /></div>
            </form>
            <form action={deleteArticleCost} className="mt-3"><input type="hidden" name="costId" value={c.id} /><button className="text-sm text-red-400 hover:underline">Diesen Eintrag löschen</button></form>
          </Fold>
        );
      })}
      {subs.map((c) => <Card key={c.id}><span className="font-semibold">Abo: {c.name}</span> <span className="text-sm text-neutral-400">{eur(c.amount)} {rhythmLabel(c)}{c.perPiece ? " je Stück" : `, verteilt auf ${catalog.piecesOf(c)} Geräte`}</span>{seesPrices && <Link href="/backoffice/materialkosten/abos" className="ml-2 text-sm text-amber-400 hover:underline">Zu den Abos</Link>}</Card>)}
      {canEdit && (
        <Fold isNew title="Kosten hinzufügen" meta="Wartung, Prüfung, Verschleißteile, Versicherung">
          <form action={saveArticleCost} className="grid gap-3 sm:grid-cols-3">{fields()}<div><SaveButton label="Hinzufügen" /></div></form>
          <p className="mt-3 text-xs text-neutral-500">Sobald du zu einer Art etwas einträgst, ersetzt das die Schätzung aus den Vorgaben. Monatliche oder jährliche Verträge gehören zu den {seesPrices ? <Link href="/backoffice/materialkosten/abos" className="text-amber-400">Abos</Link> : "Abos"}.</p>
        </Fold>
      )}
    </>
  );
}
