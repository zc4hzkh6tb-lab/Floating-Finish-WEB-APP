import type { RunningCost } from "@prisma/client";
import { numText, RHYTHMS, rhythmLabel } from "@/lib/costing";
import { L } from "../ui";

/** Gemeinsame Felder für laufende Kosten und Abos: Betrag, Rhythmus, Geltung. */
export function CostFields({ c, unit, rhythm }: { c?: RunningCost; unit: string; rhythm: string }) {
  const value = c ? `${c.per}:${c.every}` : rhythm;
  return (
    <>
      <L label="Betrag netto (€)"><input name="amount" defaultValue={numText(c?.amount)} inputMode="decimal" autoComplete="off" required className="input" /></L>
      <L label="Wie oft?"><select name="rhythm" defaultValue={value} className="input">{RHYTHMS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}{c && !RHYTHMS.some(([k]) => k === value) && <option value={value}>{rhythmLabel(c)}</option>}</select></L>
      <L label="Gilt für"><select name="scope" defaultValue={c && !c.perPiece ? "gesamt" : "stueck"} className="input"><option value="stueck">je Stück</option><option value="gesamt">{unit}</option></select></L>
    </>
  );
}
