const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const day = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
const addDays = (d: Date, n: number) => new Date(+d + n * 86400000);
const local = (d: Date, hhmm: string) => `${day(d)}T${hhmm.replace(":", "")}00`;

/** Zeilen über 75 Byte umbrechen (RFC 5545), ohne Umlaute zu zerschneiden. */
function fold(line: string) {
  const parts: string[] = [];
  let cur = "";
  let size = 0;
  for (const ch of line) {
    const n = Buffer.byteLength(ch);
    if (size + n > 74) { parts.push(cur); cur = ""; size = 0; }
    cur += ch;
    size += n;
  }
  return [...parts, cur].join("\r\n ");
}

const VTIMEZONE = [
  "BEGIN:VTIMEZONE", "TZID:Europe/Berlin",
  "BEGIN:DAYLIGHT", "TZOFFSETFROM:+0100", "TZOFFSETTO:+0200", "TZNAME:CEST", "DTSTART:19700329T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "END:DAYLIGHT",
  "BEGIN:STANDARD", "TZOFFSETFROM:+0200", "TZOFFSETTO:+0100", "TZNAME:CET", "DTSTART:19701025T030000", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "END:STANDARD",
  "END:VTIMEZONE",
];

export type IcsEvent = {
  uid: string;
  title: string;
  date: Date;
  endDate?: Date; // letzter Tag (einschließlich)
  startTime?: string; // leer = ganztägig
  endTime?: string;
  place?: string;
  description?: string;
  category?: string;
  tentative?: boolean;
  free?: boolean; // belegt den Kalender nicht
};

const plus30 = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  const t = Math.min(h * 60 + m + 30, 23 * 60 + 59);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};

export function buildIcs(name: string, events: IcsEvent[], color?: string) {
  const now = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Floating Finish//Team-App//DE", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${esc(name)}`, "X-WR-TIMEZONE:Europe/Berlin", ...(color ? [`X-APPLE-CALENDAR-COLOR:${color}`] : []), ...VTIMEZONE];
  for (const e of events) {
    const last = e.endDate ?? e.date;
    lines.push("BEGIN:VEVENT", `UID:${e.uid}@floating-finish`, `DTSTAMP:${now}`);
    if (e.startTime) {
      const end = e.endTime ?? plus30(e.startTime);
      // Ende nach Mitternacht (z. B. 18:00–01:00) gehört zum Folgetag
      const endDay = +last === +e.date && end < e.startTime ? addDays(last, 1) : last;
      lines.push(`DTSTART;TZID=Europe/Berlin:${local(e.date, e.startTime)}`, `DTEND;TZID=Europe/Berlin:${local(endDay, end)}`);
    } else lines.push(`DTSTART;VALUE=DATE:${day(e.date)}`, `DTEND;VALUE=DATE:${day(addDays(last, 1))}`);
    lines.push(`SUMMARY:${esc(e.title)}`);
    if (e.place) lines.push(`LOCATION:${esc(e.place)}`);
    if (e.description) lines.push(`DESCRIPTION:${esc(e.description)}`);
    if (e.category) lines.push(`CATEGORIES:${esc(e.category)}`);
    if (e.tentative) lines.push("STATUS:TENTATIVE");
    lines.push(`TRANSP:${e.free ? "TRANSPARENT" : "OPAQUE"}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
