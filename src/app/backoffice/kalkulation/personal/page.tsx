import { crewRates, getRules } from "@/lib/costingDb";
import { numText } from "@/lib/costing";
import { requireArea } from "@/lib/gate";
import { eur } from "@/lib/labels";
import { Card, Page, SaveButton } from "../../ui";
import { saveCrewRates } from "../actions";
import { CrewCalculator } from "../CrewCalculator";

export const dynamic = "force-dynamic";
export const metadata = { title: "Personal kalkulieren" };

export default async function CrewPage() {
  await requireArea("angebote");
  const rules = await getRules();
  const rates = await crewRates(rules);
  return (
    <Page title="Personal & Fahrt" intro="Was eine Person auf dem Job mit Verpflegung, Übernachtung und Fahrt wirklich kostet, was du dafür nimmst und was übrig bleibt.">
      <CrewCalculator rates={rates.map(({ id, name, cost, price }) => ({ id, name, cost, price }))} rules={rules} />
      <Card title="Tagessätze je Position">
        <p className="mb-3 text-sm text-neutral-400">Diese Sätze schlägt der Rechner vor. Leere Felder nehmen im Einkauf den Durchschnitt der Tagessätze aus den Personalakten und im Verkauf {numText(rules.general.crewProfitPct)} % Aufschlag. Neue Positionen legst du unter Einstellungen, Mitarbeiter, Positionen an.</p>
        <form action={saveCrewRates} className="space-y-3">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-neutral-400 [&_th]:pr-3"><tr><th className="py-1">Position</th><th>Einkauf / Tag (€)</th><th>Verkauf / Tag (€)</th><th className="text-right">Bleibt / Tag</th></tr></thead>
              <tbody>
                {rates.map((r) => (
                  <tr key={r.id} className="border-t border-neutral-800">
                    <td className="py-1.5 pr-3"><input type="hidden" name="positionId" value={r.id} />{r.name}{r.average != null && <div className="text-xs text-neutral-500">Ø Personalakte {eur(r.average)} ({r.people} {r.people === 1 ? "Person" : "Personen"})</div>}</td>
                    <td className="pr-3"><input name={`cost_${r.id}`} defaultValue={numText(r.dayCost)} placeholder={numText(r.average) || "offen"} inputMode="decimal" aria-label={`Einkauf ${r.name}`} className="input !w-32 !py-1" /></td>
                    <td className="pr-3"><input name={`price_${r.id}`} defaultValue={numText(r.dayPrice)} placeholder={numText(r.suggestedPrice) || "offen"} inputMode="decimal" aria-label={`Verkauf ${r.name}`} className="input !w-32 !py-1" /></td>
                    <td className={`text-right ${r.price < r.cost ? "text-red-400" : ""}`}>{r.cost || r.price ? eur(r.price - r.cost) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <SaveButton label="Tagessätze speichern" />
        </form>
      </Card>
    </Page>
  );
}
