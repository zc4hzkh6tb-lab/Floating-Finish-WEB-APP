// Auftraggebermappe: Aufbau und Einstellungen. Ohne Datenbank, genutzt auf Server und Client.
import type { ContentOptions, DocBlock } from "./docDesign";
import type { PlanData } from "./plan";

export const FOLDER_PARTS = {
  beistellung: { title: "Das stellt der Auftraggeber", help: "Strom, Wasser, Internet, Platz: was vor Ort bereitstehen muss" },
  angebot: { title: "Angebot und Preise", help: "Alle Positionen mit Preisen" },
  material: { title: "Material und Leistungen", help: "Was wir mitbringen, ohne Preise" },
  plan: { title: "Aufbauplan und Anschlüsse", help: "Pläne, die für den Kunden freigegeben sind" },
  led: { title: "Daten zur LED-Wand", help: "Nur, wenn wir eine Wand mitbringen" },
} as const;
export type PartKey = keyof typeof FOLDER_PARTS;
/** before und after stehen über und unter dem Inhalt des Teils. */
export type PartConfig = { key: PartKey; title: string; on: boolean; before: string; after: string };
export const PART_TEXTS: Record<PartKey, { before: string; after: string }> = {
  beistellung: { before: "", after: "" },
  angebot: { before: "Sehr geehrte Damen und Herren,\n\n{einleitung}", after: "{schluss}\n\nMit freundlichen Grüßen\n{firma}" },
  material: { before: "", after: "" },
  plan: { before: "", after: "" },
  led: { before: "", after: "" },
};

/** Kurztext der ersten Seite: höchstens ein Viertel der Seite. */
export const MAX_SUMMARY = 700;

export type FolderConfig = {
  title: string;
  summary: string;
  parts: PartConfig[];
  confirmTitle: string;
  confirmText: string;
};

export const DEFAULT_FOLDER: FolderConfig = {
  title: "Auftraggebermappe",
  summary: "Wir übertragen {veranstaltung} in {ort} live. Grundlage ist {paket}. {paketbeschreibung} {addons}",
  parts: (Object.keys(FOLDER_PARTS) as PartKey[]).map((key) => ({ key, title: FOLDER_PARTS[key].title, on: true, ...PART_TEXTS[key] })),
  confirmTitle: "Passt alles?",
  confirmText: "Mit der Bestätigung wird das Angebot {angebot} über {summe} zum verbindlichen Auftrag. Sie bestätigen auch, dass Sie die oben genannten Dinge rechtzeitig bereitstellen.",
};

const text = (v: unknown, def: string, max: number) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, max) || def : def);

/** Darf leer sein. Fehlt der Wert ganz, gilt die Vorgabe. */
const free = (v: unknown, def: string) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").slice(0, 5000) : def);

/** Macht aus gespeicherten Einstellungen immer eine vollständige Konfiguration. */
export function cleanFolderConfig(raw: unknown): FolderConfig {
  const d = DEFAULT_FOLDER;
  if (!raw || typeof raw !== "object") return d;
  const r = raw as Record<string, unknown>;
  const given = (Array.isArray(r.parts) ? r.parts : []) as Partial<PartConfig>[];
  const parts: PartConfig[] = [];
  for (const p of given) if (p?.key && Object.hasOwn(FOLDER_PARTS, p.key) && !parts.some((x) => x.key === p.key)) parts.push({ key: p.key, title: text(p.title, FOLDER_PARTS[p.key].title, 80), on: p.on !== false, before: free(p.before, PART_TEXTS[p.key].before), after: free(p.after, PART_TEXTS[p.key].after) });
  for (const p of d.parts) if (!parts.some((x) => x.key === p.key)) parts.push(p);
  return {
    title: text(r.title, d.title, 80),
    summary: text(r.summary, d.summary, MAX_SUMMARY),
    parts,
    confirmTitle: text(r.confirmTitle, d.confirmTitle, 120),
    confirmText: text(r.confirmText, d.confirmText, 2000),
  };
}

export type FolderItem = { id: string; kind: string; level: number; name: string; description: string | null; quantity: number; unit: string; unitPrice: number; discount: number };
export type Connection = { area: string; label: string; name: string };
/** Inhalt der Mappe. Wird bei der Bestätigung genau so gespeichert. */
export type Folder = {
  title: string;
  summary: string;
  offer: { number: number; title: string; variant: string | null; intro: string | null; outro: string | null; vatRate: number; date: string; validUntil: string | null; items: FolderItem[] };
  job: { number: number; eventName: string; organizer: string; contact: string; location: string; days: string[]; recipient: string[] };
  company: { name: string; address: string; contact: string; bank: string };
  parts: { key: PartKey; title: string; before?: string; after?: string }[];
  /** Aufbau und Texte der ersten Seite sowie der Zusatzseiten. Fehlt bei älteren Bestätigungen. */
  blocks?: DocBlock[];
  options?: ContentOptions;
  needs: { area: string; name: string; amount: string | null; place: string | null }[];
  material: { group: string; items: { name: string; quantity: number; unit: string }[] }[];
  plans: { id: string; name: string; data: PlanData; connections: Connection[] }[];
  led: { rows: [string, string][]; terms: string | null } | null;
  confirmTitle: string;
  confirmText: string;
};
