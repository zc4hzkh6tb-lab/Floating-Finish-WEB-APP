import { GENERAL_FIELDS, KIND_FIELDS, KINDS, numText } from "@/lib/costing";
import { getRules } from "@/lib/costingDb";
import { requireArea } from "@/lib/gate";
import { ARTICLE_KIND } from "@/lib/labels";
import { Card, L, Page, SaveButton } from "../../ui";
import { saveDefaults } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Vorgaben Kostenrechner" };

export default async function DefaultsPage({ searchParams }: { searchParams: Promise<{ fehler?: string }> }) {
  await requireArea("angebote");
  const [rules, { fehler }] = await Promise.all([getRules(), searchParams]);
  return (
    <Page title="Vorgaben" intro="Aus diesen Werten entstehen alle automatischen Vorschläge. Wer im Rechner selbst etwas einträgt, überschreibt sie nur dort. Die Startwerte sind Annahmen, bitte an eure Erfahrung anpassen.">
      {fehler && <p role="alert" className="text-sm text-red-400">Nicht gespeichert: Betriebszeit und Miettage müssen über 0 liegen, der Restwert und der Set-Nachlass höchstens bei 100 %.</p>}
      <form action={saveDefaults} className="space-y-4">
        <Card title="Vorschläge je Artikelart">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-neutral-400"><tr><th className="py-1 pr-3">Wert</th>{KINDS.map((k) => <th key={k} className="pr-3">{ARTICLE_KIND[k]}</th>)}</tr></thead>
              <tbody>
                {KIND_FIELDS.map(([key, label]) => (
                  <tr key={key} className="border-t border-neutral-800">
                    <td className="py-1.5 pr-3">{label}</td>
                    {KINDS.map((k) => <td key={k} className="pr-3">{k === "VERBRAUCH" && key !== "profitPct" ? <span className="text-neutral-600">–</span> : <input name={`${k}_${key}`} defaultValue={numText(rules.kinds[k][key])} inputMode="decimal" aria-label={`${label}, ${ARTICLE_KIND[k]}`} className="input !w-24 !py-1" />}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-neutral-500">Prozentwerte pro Jahr beziehen sich auf den Neupreis. Verbrauchsmaterial gilt nach einem Einsatz als aufgebraucht.</p>
        </Card>
        <Card title="Allgemein">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {GENERAL_FIELDS.map(([key, label, help]) => <L key={key} label={label}><input name={`g_${key}`} defaultValue={numText(rules.general[key])} inputMode="decimal" className="input" />{help && <span className="mt-1 block text-xs text-neutral-500">{help}</span>}</L>)}
          </div>
          <p className="mt-3 text-xs text-neutral-500">Die Mietstaffel ({rules.scale} % je Tag) kommt aus Einstellungen, Firmendaten & Texte.</p>
        </Card>
        <SaveButton label="Vorgaben speichern" />
      </form>
    </Page>
  );
}
