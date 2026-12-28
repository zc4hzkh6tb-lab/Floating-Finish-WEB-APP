import { EMPLOYMENT, EMPLOYMENT_KEYS, employmentOf } from "@/lib/employment";

/** Auswahl der Beschäftigungsart. Ein alter Freitext, der zu keiner Art passt, bleibt wählbar. */
export function EmploymentSelect({ value }: { value: string | null }) {
  const kind = employmentOf(value);
  return (
    <select name="employment" defaultValue={kind ?? value ?? ""} className="input">
      <option value="">ohne Angabe</option>
      {EMPLOYMENT_KEYS.map((k) => <option key={k} value={k}>{EMPLOYMENT[k]}</option>)}
      {!kind && value && <option value={value}>{value}</option>}
    </select>
  );
}
