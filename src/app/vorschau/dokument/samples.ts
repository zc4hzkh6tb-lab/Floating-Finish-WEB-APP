// Beispieldaten für die Vorschau der Dokumente.
import type { CheckData, InvoiceData, PlanSectionRows, RundownRow } from "@/components/docs/content";
import type { ProjectInfo } from "@/components/docs/DocSheet";
import type { DocLine } from "@/lib/documents";
import type { Folder } from "@/lib/folder";
import type { PlanData } from "@/lib/plan";

export const DATE = "15.03.2027";
export const RECIPIENT = ["Motorsportclub Musterstadt e. V.", "Alex Beispiel", "Am Sportplatz 4", "12345 Musterstadt"];
export const PROJECT: ProjectInfo = {
  number: 123, eventName: "Tractor Pulling Musterstadt", organizer: "Motorsportclub Musterstadt e. V.", location: "Festwiese Musterstadt", days: ["Sa. 12.06.2027 09:00–18:00", "So. 13.06.2027 10:00–17:00"],
  contact: "Alex Beispiel · 0151 0000000 · alex@example.com", owner: "Kim Muster", updatedAt: "2027-03-15T10:00:00.000Z",
};

const line = (x: Partial<DocLine> & { name: string }): DocLine => ({ number: null, description: null, kind: "ARTICLE", quantity: 1, unit: "Stk.", days: 1, unitPrice: 0, rentIn: false, category: "Kameratechnik", storage: "Regal A1", weightKg: 4, volumeL: 20, ...x });
export const LINES: DocLine[] = [
  line({ name: "Übertragungstechnik", kind: "HEADING" }),
  line({ number: "1001", name: "Livestream-Anlage mittel", description: "Bildregie, Ton, Grafikeinblendungen", days: 1.5, unitPrice: 1800, weightKg: 85, volumeL: 600 }),
  line({ number: "1010", name: "Kamera mit Bedienung", quantity: 3, days: 1.5, unitPrice: 320, discount: 10, category: "Kameratechnik" }),
  line({ number: "1022", name: "SDI-Kabel 50 m", quantity: 6, unit: "Stk.", level: 1, category: "Kabel", storage: "Regal C2", weightKg: 3.2 }),
  line({ name: "Zwischensumme", kind: "SUBTOTAL" }),
  line({ name: "Leistungen", kind: "HEADING" }),
  line({ number: "2001", name: "Kommentar, zwei Personen", kind: "SERVICE", quantity: 2, unit: "Tage", unitPrice: 280, category: "Personal" }),
];
export const PHYSICAL = LINES.filter((l) => l.kind === "ARTICLE");
const job = { number: PROJECT.number, eventName: PROJECT.eventName, organizer: PROJECT.organizer, contactName: "Alex Beispiel", contactEmail: null, contactPhone: null, location: PROJECT.location, days: PROJECT.days, address: RECIPIENT };
export const INVOICE: InvoiceData = { job, lines: LINES, basis: 4556, ref: { number: 2041, net: 4556 } };
export const NET = 4556;

const item = (l: DocLine, i: number) => ({ id: String(i), kind: l.kind === "ARTICLE" || l.kind === "SERVICE" ? "ITEM" : l.kind, level: l.level ?? 0, name: l.name, description: l.description, quantity: l.quantity, unit: l.unit, unitPrice: Math.round(l.unitPrice * l.days), discount: l.discount ?? 0 });
export const OFFER_ITEMS = LINES.map(item);
const plan = {
  items: [
    { id: "a", symbolId: "", name: "Kamera", shape: "CAM_MANNED", color: "#2563eb", x: 220, y: 180, rot: 0, label: "K1" },
    { id: "b", symbolId: "", name: "Kamera", shape: "CAM_MANNED", color: "#2563eb", x: 780, y: 180, rot: 0, label: "K2" },
  ],
  lines: [],
  zones: [{ id: "z", x: 80, y: 260, w: 840, h: 160, label: "Bahn 100 m", fill: "#d6b98c", stroke: "#8a6d3b" }],
  legend: "below",
} as PlanData;
export const FOLDER: Omit<Folder, "company" | "title" | "blocks" | "options" | "parts" | "confirmTitle" | "confirmText"> = {
  summary: "Wir übertragen Tractor Pulling Musterstadt in Musterstadt live. Grundlage ist das Paket Mittel. Drei Kameras, Kommentar und Grafiken sind dabei.",
  offer: { number: 1042, title: "Livestream", variant: null, intro: "vielen Dank für Ihre Anfrage. Gerne bieten wir Ihnen den Livestream Ihrer Veranstaltung wie folgt an:", outro: "Wir freuen uns auf die Zusammenarbeit.", vatRate: 19, date: DATE, validUntil: "14.04.2027", items: OFFER_ITEMS },
  job: { number: PROJECT.number, eventName: PROJECT.eventName, organizer: PROJECT.organizer, contact: PROJECT.contact, location: PROJECT.location, days: PROJECT.days, recipient: RECIPIENT },
  needs: [
    { area: "STROM", name: "Anschluss für die Regie", amount: "1 × CEE 16 A", place: "am Regieplatz" },
    { area: "INTERNET", name: "Internetanschluss", amount: "50 Mbit/s Upload", place: "am Regieplatz" },
  ],
  material: [{ group: "Kameratechnik", items: [{ name: "Kamera", quantity: 3, unit: "Stk." }] }, { group: "Regie", items: [{ name: "Livestream-Anlage mittel", quantity: 1, unit: "Stk." }] }],
  plans: [{ id: "p", name: "Aufbauplan", data: plan, connections: [{ area: "STROM", label: "S1", name: "CEE 16 A" }] }],
  led: { rows: [["Anzahl", "1"], ["Größe je Wand", "4 × 2,5 m"], ["Standort", "am Ziel"]], terms: null },
};

export const REPORT = { views: 18420, peak: 2310, text: "Spannendes Finale in der freien Klasse, viele Zuschauer im Chat.", links: "https://www.example.com/aufzeichnung", rundown: [{ id: "1", time: "10:00", title: "Eröffnung", kind: "KLASSE" }, { id: "2", time: "10:15", title: "Garden Pulling", kind: "KLASSE" }] };
export const CHECKS: CheckData[] = [{ id: "1", at: "12.06.2027, 08:10", by: "Kim Muster", connection: "Glasfaser", uploadMbps: 48, downloadMbps: 95, pingMs: 12, notes: null, items: [{ label: "Alle Kamerabilder liegen an", ok: true }, { label: "Ton geprüft", ok: true }] }];
export const RUNDOWN: RundownRow[] = [
  { id: "1", day: "2027-06-12", time: "09:45", title: "Vorprogramm", note: "Sponsorenfilm", kind: "WERBUNG", durationMin: 15 },
  { id: "2", day: "2027-06-12", time: "10:00", title: "Garden Pulling", note: null, kind: "KLASSE", durationMin: 60 },
  { id: "3", day: "2027-06-12", time: "11:00", title: "Pause", note: null, kind: "PAUSE", durationMin: 20 },
];
export const SECTIONS: PlanSectionRows[] = [{ id: "a", name: "Regie", color: "#2563eb", kg: 97.8, rows: [{ key: "1", number: "1001", name: "Livestream-Anlage mittel", qty: 1, source: ["R1"], storage: "Regal A1" }, { key: "2", number: "1022", name: "SDI-Kabel 50 m", qty: 4, source: ["V1", "V2"], storage: "Regal C2" }] }];
