/** Datum als TT.MM.JJJJ oder JJJJ-MM-TT, sonst null. */
export function parseDay(v: string): Date | null {
  const m = v.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  const iso = m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : v;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const x = new Date(iso + "T00:00:00Z");
  return Number.isNaN(x.getTime()) || x.toISOString().slice(0, 10) !== iso ? null : x;
}

/** Terminliste, eine Zeile je Termin: „Datum; Name; Ort“, optional mit Bis-Datum („20.06.2027-21.06.2027“). Unlesbare Zeilen fallen weg. */
export function parseEventRows(text: string) {
  return text
    .split("\n")
    .map((l) => l.split(/[;\t]/).map((x) => x.trim()))
    .filter((r) => r.length >= 2 && r[0] && r[1])
    .flatMap(([when, name, place]) => {
      const [a, b] = when.split(/\s*[-–]\s*(?=\d{1,2}\.)/);
      const date = parseDay(a);
      const end = b ? parseDay(b) : null;
      return date ? [{ date, endDate: end && end > date ? end : null, name, place: place || "" }] : [];
    });
}
