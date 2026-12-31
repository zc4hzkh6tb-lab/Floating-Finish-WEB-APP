// Gestaltung der Kundenseiten (Startseite, Buchung, Danke-Seite, Portal, Online-Angebot).
// Ohne Datenbank, damit Seiten, Editor und Live-Vorschau dieselben Regeln nutzen.

export const PAGES = {
  start: { label: "Startseite", help: "Die erste Seite, die ein Kunde sieht." },
  buchung: { label: "Buchungsseite", help: "Steht über dem ersten Schritt der Buchung. Das Formular selbst kommt darunter, seine Texte stehen unter „Buchungstexte“." },
  danke: { label: "Danke-Seite", help: "Steht unter dem Dank nach dem Absenden einer Anfrage." },
  portal: { label: "Kundenportal", help: "Steht oben im Portal, über Terminen, Angeboten und Dateien. Alle Kunden sehen dasselbe." },
} as const;
export type PageKey = keyof typeof PAGES;

export type Item = Record<string, string>;
export type Value = string | Item[];

export type Field = {
  key: string;
  label: string;
  type: "text" | "long" | "image" | "url" | "select" | "datetime" | "list";
  def?: string;
  help?: string;
  options?: [value: string, label: string][];
  /** nur bei Listen */
  fields?: Field[];
  itemLabel?: string;
  max?: number;
};

const heading: Field = { key: "title", label: "Überschrift", type: "text" };
const text: Field = { key: "text", label: "Text", type: "long" };
const buttons = (max: number): Field => ({
  key: "buttons",
  label: "Knöpfe",
  type: "list",
  itemLabel: "Knopf",
  max,
  fields: [
    { key: "label", label: "Beschriftung", type: "text" },
    { key: "url", label: "Ziel", type: "url", help: "/buchen, /buchen/schnell oder eine Webadresse" },
  ],
});

export const BLOCKS = {
  hero: {
    label: "Titelbild",
    help: "Großes Bild mit Überschrift und Knöpfen",
    fields: [
      { key: "image", label: "Hintergrundbild", type: "image" },
      { key: "shade", label: "Bild abdunkeln", type: "select", def: "60", options: [["0", "gar nicht"], ["30", "leicht"], ["60", "mittel"], ["80", "stark"]], help: "Damit die Schrift auf dem Bild gut lesbar bleibt" },
      { key: "motif", label: "Motiv, solange kein Bild gewählt ist", type: "select", def: "", options: [["", "keins"], ["bahn", "gezeichneter Traktor auf der Bahn"]] },
      { key: "look", label: "Überschriften auf dieser Seite", type: "select", def: "", options: [["", "wie überall"], ["plakat", "groß und schmal wie auf einem Plakat"]] },
      { key: "height", label: "Höhe", type: "select", def: "gross", options: [["klein", "niedrig"], ["mittel", "mittel"], ["gross", "hoch"]] },
      { key: "kicker", label: "Zeile über der Überschrift", type: "text" },
      heading,
      text,
      buttons(3),
      { key: "big", label: "Erster Knopf", type: "select", def: "nein", options: [["nein", "normal groß"], ["ja", "besonders groß"]] },
    ],
  },
  packages: {
    label: "Pakete",
    help: "Alle aktiven Pakete aus den Stammdaten, mit Bild und Knopf zur Buchung",
    only: ["start"],
    fields: [
      heading,
      text,
      { key: "prices", label: "Preisangabe", type: "select", def: "ja", options: [["ja", "zeigen"], ["nein", "weglassen"]], help: "Name, Beschreibung und Preis kommen aus den Stammdaten, die Bilder aus „Paketbilder“" },
      { key: "button", label: "Beschriftung des Knopfs", type: "text", def: "Stream buchen" },
    ],
  },
  text: { label: "Text", help: "Überschrift und Text", fields: [heading, text, { key: "align", label: "Ausrichtung", type: "select", def: "links", options: [["links", "links"], ["mitte", "mittig"]] }] },
  imageText: {
    label: "Bild mit Text",
    help: "Bild auf einer Seite, Text daneben",
    fields: [{ key: "image", label: "Bild", type: "image" }, { key: "motif", label: "Motiv, solange kein Bild gewählt ist", type: "select", def: "", options: [["", "keins"], ["regie", "gezeichneter Regieplatz"]] }, { key: "side", label: "Bild steht", type: "select", def: "links", options: [["links", "links"], ["rechts", "rechts"]] }, heading, text, buttons(2)],
  },
  cards: {
    label: "Kacheln",
    help: "Mehrere Punkte nebeneinander, mit oder ohne Bild",
    fields: [heading, { ...text, label: "Text unter der Überschrift" }, { key: "steps", label: "Reihenfolge", type: "select", def: "nein", options: [["nein", "ohne Nummern"], ["ja", "Schritte 1, 2, 3"]] }, { key: "items", label: "Kacheln", type: "list", itemLabel: "Kachel", max: 12, fields: [{ key: "image", label: "Bild", type: "image" }, { key: "icon", label: "Symbol, solange kein Bild gewählt ist", type: "select", def: "", options: [["", "keins"], ["led", "LED-Wand"], ["kamera", "Kamera"], ["mikro", "Mikrofon"], ["ton", "Ton"], ["regie", "Bildregie"], ["technik", "Technik"], ["grafik", "Grafik"], ["clip", "Clip"], ["handy", "Handy"]] }, { key: "title", label: "Titel", type: "text" }, text, { key: "url", label: "Link", type: "url" }] }],
  },
  gallery: {
    label: "Bildergalerie",
    help: "Mehrere Fotos im Raster",
    fields: [heading, { key: "items", label: "Bilder", type: "list", itemLabel: "Bild", max: 30, fields: [{ key: "image", label: "Bild", type: "image" }, { key: "title", label: "Bildunterschrift", type: "text" }] }],
  },
  video: {
    label: "YouTube-Video",
    help: "Wird erst nach einem Klick geladen",
    fields: [heading, { key: "url", label: "YouTube-Link", type: "url" }, { key: "image", label: "Vorschaubild", type: "image" }],
  },
  live: {
    label: "Livestream",
    help: "Zeigt zur eingetragenen Zeit den laufenden Stream, sonst die nächsten Termine",
    fields: [
      heading,
      text,
      { key: "dates", label: "Termine", type: "list", itemLabel: "Termin", max: 40, fields: [
        { key: "title", label: "Veranstaltung", type: "text" },
        { key: "from", label: "Beginn", type: "datetime" },
        { key: "until", label: "Ende", type: "datetime", help: "Leer = bis Mitternacht" },
        { key: "url", label: "YouTube-Link zu diesem Stream", type: "url", help: "Leer = der laufende Stream des Kanals" },
      ] },
      { key: "channel", label: "YouTube-Kanal-ID", type: "text", help: "Beginnt mit UC, steht bei YouTube unter Einstellungen → Erweiterte Einstellungen" },
      { key: "url", label: "Video, solange nichts live ist", type: "url", help: "Zum Beispiel der letzte Stream" },
      { key: "image", label: "Vorschaubild", type: "image" },
    ],
  },
  team: {
    label: "Team",
    help: "Personen mit Foto und Aufgabe. Erscheint nur mit Einwilligung.",
    fields: [
      heading,
      text,
      { key: "items", label: "Personen", type: "list", itemLabel: "Person", max: 40, fields: [
        { key: "consent", label: "Schriftliche Einwilligung für Name und Foto", type: "select", def: "nein", options: [["nein", "fehlt noch, nicht anzeigen"], ["ja", "liegt vor"]] },
        { key: "image", label: "Foto", type: "image" },
        { key: "title", label: "Name", type: "text" },
        { key: "role", label: "Aufgabe", type: "text", help: "Am besten die Tätigkeit nennen, z. B. Bildregie oder Kamera" },
        { key: "status", label: "Zusammenarbeit", type: "select", def: "frei", options: [["frei", "selbstständig"], ["fest", "fest bei Floating Finish"]] },
        { key: "text", label: "Kurzer Text", type: "long" },
        { key: "url", label: "Eigene Webseite", type: "url" },
      ] },
    ],
  },
  ad: {
    label: "Werbefläche",
    help: "Bild eines Werbepartners, wird immer als „Anzeige“ gekennzeichnet",
    fields: [{ key: "image", label: "Werbebild", type: "image" }, { key: "title", label: "Werbepartner", type: "text" }, { key: "url", label: "Link", type: "url" }],
  },
  logos: {
    label: "Partner-Logos",
    help: "Vereine, Serien oder Sponsoren",
    fields: [heading, { key: "items", label: "Logos", type: "list", itemLabel: "Logo", max: 30, fields: [{ key: "image", label: "Logo", type: "image" }, { key: "title", label: "Name", type: "text" }, { key: "url", label: "Link", type: "url" }] }],
  },
  faq: {
    label: "Häufige Fragen",
    help: "Fragen zum Aufklappen",
    fields: [heading, { key: "items", label: "Fragen", type: "list", itemLabel: "Frage", max: 30, fields: [{ key: "title", label: "Frage", type: "text" }, { key: "text", label: "Antwort", type: "long" }] }],
  },
  cta: { label: "Aufruf mit Knopf", help: "Kurzer Text und Knöpfe", fields: [heading, text, buttons(3)] },
  social: { label: "Social Media", help: "Große Knöpfe zu euren Kanälen", fields: [heading, text] },
} satisfies Record<string, { label: string; help: string; only?: PageKey[]; fields: Field[] }>;
export type BlockType = keyof typeof BLOCKS;

export const TONES: [value: string, label: string][] = [["normal", "wie die Seite"], ["abgesetzt", "abgesetzt"], ["akzent", "in der Akzentfarbe"]];
export type Block = { id: string; type: BlockType; hidden: boolean; tone: string; data: Record<string, Value> };

export const SOCIALS: { key: string; label: string; base?: string; example: string }[] = [
  { key: "instagram", label: "Instagram", base: "https://www.instagram.com/", example: "@name oder Link" },
  { key: "facebook", label: "Facebook", base: "https://www.facebook.com/", example: "Seitenname oder Link" },
  { key: "youtube", label: "YouTube", base: "https://www.youtube.com/@", example: "@kanal oder Link" },
  { key: "tiktok", label: "TikTok", base: "https://www.tiktok.com/@", example: "@name oder Link" },
  { key: "twitch", label: "Twitch", base: "https://www.twitch.tv/", example: "Kanal oder Link" },
  { key: "x", label: "X", base: "https://x.com/", example: "@name oder Link" },
  { key: "linkedin", label: "LinkedIn", base: "https://www.linkedin.com/company/", example: "Firmenname oder Link" },
  { key: "whatsapp", label: "WhatsApp", example: "Telefonnummer oder Link" },
  { key: "website", label: "Webseite", example: "www.beispiel.de" },
];

export const FONTS = {
  standard: { label: "Schlicht", body: "", head: "" },
  sportlich: { label: "Sportlich, schmale Überschriften", body: "", head: '"Barlow Condensed", ui-sans-serif, system-ui, sans-serif' },
  modern: { label: "Modern", body: "Montserrat, ui-sans-serif, system-ui, sans-serif", head: "" },
  kraeftig: { label: "Kräftig, mit Serifen", body: "", head: '"Roboto Slab", ui-serif, Georgia, serif' },
} as const;
export type FontKey = keyof typeof FONTS;

export const CORNERS = { eckig: "eckig", normal: "leicht rund", rund: "stark rund" } as const;
export const LOGO_SIZES = { klein: "klein", mittel: "mittel", gross: "groß" } as const;

export type Design = {
  accent: string;
  background: string;
  /** Kundenportal und Umgebung des Online-Angebots */
  portalBackground: string;
  backgroundImage: string;
  /** Deckkraft der Hintergrundfarbe über dem Bild in % */
  backgroundCover: string;
  font: FontKey;
  corners: keyof typeof CORNERS;
  logo: string;
  logoSize: keyof typeof LOGO_SIZES;
  /** leer = Firmenschriftzug */
  logoText: string;
  menu: Item[];
  social: Record<string, string>;
  socialInHeader: boolean;
  footerText: string;
  footerLinks: Item[];
  pages: Record<PageKey, Block[]>;
  packageImages: Record<string, string>;
  addonImages: Record<string, string>;
};

export const DEFAULT_ACCENT = "#fe9a00";
export const DEFAULT_BACKGROUND = "#0a0a0a";
export const COVERS: [value: string, label: string][] = [["70", "Bild deutlich"], ["82", "Bild dezent"], ["92", "Bild kaum sichtbar"]];
export const LINK_FIELDS: Field[] = [{ key: "label", label: "Beschriftung", type: "text" }, { key: "url", label: "Ziel", type: "url" }];

/** Startwerte: sehen so aus wie die Seiten vor dem Baukasten. */
export function defaultDesign(start: { kicker: string; title: string; text: string }): Design {
  return {
    accent: DEFAULT_ACCENT,
    background: DEFAULT_BACKGROUND,
    portalBackground: "#f5f5f5",
    backgroundImage: "",
    backgroundCover: "82",
    font: "standard",
    corners: "normal",
    logo: "",
    logoSize: "mittel",
    logoText: "",
    menu: [{ label: "Buchen", url: "/buchen" }],
    social: {},
    socialInHeader: true,
    footerText: "",
    footerLinks: [{ label: "Impressum", url: "" }, { label: "Datenschutz", url: "" }],
    pages: {
      start: [{ id: "titel", type: "hero", hidden: false, tone: "normal", data: { image: "", shade: "60", height: "gross", ...start, buttons: [{ label: "Jetzt Stream anfragen", url: "/buchen" }, { label: "Schnellanfrage", url: "/buchen/schnell" }] } }],
      buchung: [],
      danke: [],
      portal: [],
    },
    packageImages: {},
    addonImages: {},
  };
}

export const newBlock = (type: BlockType, id: string): Block => ({
  id,
  type,
  hidden: false,
  tone: "normal",
  data: Object.fromEntries((BLOCKS[type].fields as Field[]).map((f) => [f.key, f.type === "list" ? [] : (f.def ?? "")])),
});
export const newItem = (fields: Field[]): Item => Object.fromEntries(fields.map((f) => [f.key, f.def ?? ""]));

// ---------- Eingaben säubern ----------

/** Nur Ziele, die im Browser keinen Code ausführen können. Unbekanntes wird zu "". */
export function safeUrl(raw: string): string {
  const u = raw.trim();
  if (!u) return "";
  if (/^\/(?![/\\])/.test(u) || /^#[\w-]*$/.test(u)) return u;
  if (/^(mailto:|tel:)\S+$/i.test(u)) return u;
  if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(u)) return `mailto:${u}`;
  const full = /^https?:\/\//i.test(u) ? u : /^[\w-]+(\.[\w-]+)+([/?#:]|$)/.test(u) ? `https://${u}` : "";
  try {
    return full ? new URL(full).href : "";
  } catch {
    return "";
  }
}

/** Link zum Kanal aus @name, Name, Telefonnummer oder ganzer Adresse. */
export function socialUrl(key: string, raw: string): string {
  const v = raw.trim();
  const net = SOCIALS.find((s) => s.key === key);
  if (!v || !net) return "";
  if (key === "whatsapp" && /^[+\d\s()/-]+$/.test(v)) {
    const n = v.replace(/\(0\)/g, "").replace(/\D/g, "").replace(/^00/, "").replace(/^0/, "49");
    return n.length > 6 ? `https://wa.me/${n}` : "";
  }
  if (net.base && !/^https?:\/\//i.test(v) && !v.includes("/")) {
    const name = v.replace(/^@/, "");
    if (!/\.(com|de|tv|net|org)$/i.test(name)) return /^[\w.\-äöüß]+$/i.test(name) ? net.base + encodeURIComponent(name) : "";
  }
  const u = safeUrl(v);
  return /^https?:/.test(u) ? u : "";
}

export function youtubeId(raw: string): string {
  try {
    const u = new URL(safeUrl(raw));
    const host = u.hostname.replace(/^(www|m)\./, "");
    const id = host === "youtu.be" ? u.pathname.slice(1) : host === "youtube.com" ? (u.searchParams.get("v") ?? /^\/(?:live|shorts|embed)\/([^/]+)/.exec(u.pathname)?.[1] ?? "") : "";
    return /^[\w-]{6,20}$/.test(id) ? id : "";
  } catch {
    return "";
  }
}

/** Kanal-ID (UC…) aus der ID selbst oder einem Link wie youtube.com/channel/UC… */
export const youtubeChannel = (raw: string) => /(?:^|\/channel\/)(UC[\w-]{22})(?:$|[/?#])/.exec(raw.trim())?.[1] ?? "";

/** Jetzige Uhrzeit in Deutschland im Format der Termine (2027-05-01T10:00), dadurch direkt vergleichbar. */
export const berlinNow = () => new Date().toLocaleString("sv-SE", { timeZone: "Europe/Berlin" }).slice(0, 16).replace(" ", "T");

/** Laufender und kommende Termine eines Livestream-Bausteins. */
export function liveDates(dates: Item[], now: string) {
  const list = dates.filter((x) => x.from).map((x) => ({ ...x, end: x.until || `${x.from.slice(0, 10)}T23:59` }) as Item).sort((a, b) => a.from.localeCompare(b.from));
  return { current: list.find((x) => x.from <= now && now < x.end), next: list.filter((x) => x.from > now) };
}

export const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
export const has = (o: object, k: unknown): k is string => typeof k === "string" && Object.hasOwn(o, k);
export const str = (v: unknown, max: number, def = "") => (typeof v === "string" ? v.replace(/\r\n/g, "\n").slice(0, max) : def);
export const imageId = (v: unknown) => (typeof v === "string" && /^[a-z0-9]{10,40}$/.test(v) ? v : "");
export const hex = (v: unknown, def: string) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : def);
export const oneOf = <T extends string>(v: unknown, list: readonly T[], def: T): T => (list.includes(v as T) ? (v as T) : def);

export function cleanField(f: Field, v: unknown): Value {
  if (f.type === "list") return cleanItems(v, f.fields!, f.max ?? 20);
  if (f.type === "image") return imageId(v);
  if (f.type === "select") return oneOf(v, f.options!.map(([k]) => k), f.def ?? "");
  if (f.type === "datetime") return typeof v === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v) ? v : "";
  // Adressen bleiben, wie sie getippt wurden, und werden erst beim Anzeigen geprüft
  return str(v, f.type === "long" ? 5000 : 500);
}
const cleanItems = (v: unknown, fields: Field[], max: number): Item[] => (Array.isArray(v) ? v.filter(isObj).slice(0, max).map((i) => Object.fromEntries(fields.map((f) => [f.key, cleanField(f, i[f.key]) as string]))) : []);

function cleanBlocks(v: unknown): Block[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  return v.filter(isObj).slice(0, 40).flatMap((b, i) => {
    if (!has(BLOCKS, b.type)) return [];
    const type = b.type as BlockType;
    const data = isObj(b.data) ? b.data : {};
    let id = str(b.id, 40).replace(/[^\w-]/g, "") || `b${i}`;
    while (seen.has(id)) id += "x";
    seen.add(id);
    return [{ id, type, hidden: b.hidden === true, tone: oneOf(b.tone, TONES.map(([k]) => k), "normal"), data: Object.fromEntries((BLOCKS[type].fields as Field[]).map((f) => [f.key, cleanField(f, data[f.key])])) }];
  });
}

const cleanImageMap = (v: unknown) => (isObj(v) ? Object.fromEntries(Object.entries(v).slice(0, 300).map(([k, x]) => [k.slice(0, 100), imageId(x)]).filter(([, x]) => x)) : {});

/** Macht aus gespeicherten oder gesendeten Daten immer eine vollständige, gültige Gestaltung. */
export function cleanDesign(raw: unknown, def: Design): Design {
  if (!isObj(raw)) return def;
  const social = isObj(raw.social) ? raw.social : {};
  const pages = isObj(raw.pages) ? raw.pages : null;
  return {
    accent: hex(raw.accent, def.accent),
    background: hex(raw.background, def.background),
    portalBackground: hex(raw.portalBackground, def.portalBackground),
    backgroundImage: imageId(raw.backgroundImage),
    backgroundCover: oneOf(raw.backgroundCover, COVERS.map(([k]) => k), def.backgroundCover),
    font: has(FONTS, raw.font) ? (raw.font as FontKey) : def.font,
    corners: has(CORNERS, raw.corners) ? (raw.corners as Design["corners"]) : def.corners,
    logo: imageId(raw.logo),
    logoSize: has(LOGO_SIZES, raw.logoSize) ? (raw.logoSize as Design["logoSize"]) : def.logoSize,
    logoText: str(raw.logoText, 60),
    menu: cleanItems(raw.menu, LINK_FIELDS, 6),
    social: Object.fromEntries(SOCIALS.map((s) => [s.key, str(social[s.key], 300)]).filter(([, v]) => v)),
    socialInHeader: raw.socialInHeader !== false,
    footerText: str(raw.footerText, 1000),
    footerLinks: cleanItems(raw.footerLinks, LINK_FIELDS, 10),
    pages: Object.fromEntries((Object.keys(PAGES) as PageKey[]).map((k) => [k, pages ? cleanBlocks(pages[k]) : def.pages[k]])) as Design["pages"],
    packageImages: cleanImageMap(raw.packageImages),
    addonImages: cleanImageMap(raw.addonImages),
  };
}

export const socialLinks = (d: Design) => SOCIALS.map((s) => ({ ...s, url: socialUrl(s.key, d.social[s.key] ?? "") })).filter((s) => s.url);
export const links = (items: Item[]) => items.map((i) => ({ label: i.label.trim(), url: safeUrl(i.url) })).filter((l) => l.label && l.url);
export const imageUrl = (id: string) => `/bilder/${id}`;

// ---------- Bausteine ----------

export const blockText = (b: Block, k: string) => (typeof b.data[k] === "string" ? (b.data[k] as string) : "");
export const blockList = (b: Block, k: string) => (Array.isArray(b.data[k]) ? (b.data[k] as Item[]) : []);
/** Personen erscheinen nur mit Einwilligung. */
export const shownPeople = (b: Block) => blockList(b, "items").filter((i) => i.consent === "ja" && i.title);

/** Bausteine, die (noch) nichts zeigen würden. Der Editor weist darauf hin, die Seite lässt sie weg. */
export function emptyReason(b: Block, d: Design): string | null {
  if (b.type === "video" && !youtubeId(blockText(b, "url"))) return blockText(b, "url") ? "Den YouTube-Link erkenne ich nicht" : "Es fehlt noch der YouTube-Link";
  if (b.type === "live" && !youtubeId(blockText(b, "url")) && !liveDates(blockList(b, "dates"), berlinNow()).next.length && !liveDates(blockList(b, "dates"), berlinNow()).current) return "Es fehlt noch ein Termin oder ein Video";
  if (b.type === "team" && !shownPeople(b).length) return blockList(b, "items").length ? "Noch keine Person mit Name und Einwilligung" : "Es fehlt noch eine Person";
  if (b.type === "ad" && !blockText(b, "image")) return "Es fehlt noch das Werbebild";
  if (b.type === "social" && !socialLinks(d).length) return "Unter „Social Media“ ist noch kein Kanal eingetragen";
  if ((b.type === "gallery" || b.type === "logos") && !blockList(b, "items").some((i) => i.image)) return "Es fehlt noch ein Bild";
  if (b.type === "faq" && !blockList(b, "items").some((i) => i.title)) return "Es fehlt noch eine Frage";
  if (b.type === "cards" && !blockList(b, "items").some((i) => i.title || i.text || i.image)) return "Es fehlt noch eine Kachel";
  if (b.type === "cta" && blockList(b, "buttons").some((x) => x.label.trim()) && !links(blockList(b, "buttons")).length) return "Der Knopf hat noch kein Ziel";
  if (["text", "cta", "imageText", "hero"].includes(b.type) && !blockText(b, "title") && !blockText(b, "text") && !blockText(b, "image") && !blockText(b, "motif")) return "Noch ohne Inhalt";
  return null;
}

/** Menüpunkte zu Abschnitten der Startseite, die gerade nichts zeigen, führen ins Leere und fallen weg. */
export const menuLinks = (d: Design) => links(d.menu.filter((m) => {
  const b = /^\/?#/.test(m.url) && d.pages.start.find((x) => x.id === m.url.replace(/^\/?#/, ""));
  return !b || (!b.hidden && !emptyReason(b, d));
}));

// ---------- Farben ----------

type Rgb = [number, number, number];
const rgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
const toHex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const mix = (a: Rgb, b: Rgb, part: number) => a.map((v, i) => v + (b[i] - v) * part) as Rgb;
const lum = (c: Rgb) => c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a: Rgb, b: Rgb) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [255, 255, 255];
const pole = (bg: Rgb) => (contrast(bg, BLACK) > contrast(bg, WHITE) ? BLACK : WHITE);

/** Farbe so weit aufhellen oder abdunkeln, bis sie auf dem Hintergrund lesbar ist. */
function readable(c: Rgb, bg: Rgb, min: number): Rgb {
  const to = pole(bg);
  for (let p = 0; p < 1; p += 0.05) {
    const x = mix(c, to, p);
    if (contrast(x, bg) >= min) return x;
  }
  return to;
}

/** Lesbare Schriftfarbe (schwarz oder weiß) auf einer Fläche. */
export const onColor = (background: string) => toHex(pole(rgb(background)));
/** Farbe so weit abdunkeln, dass sie als Schrift auf weißem Papier lesbar ist. */
export const inkOnWhite = (color: string) => toHex(readable(rgb(color), WHITE, 3.5));
export const isLight = (background: string) => pole(rgb(background)) === BLACK;

/**
 * CSS-Variablen für eine Kundenseite. Die Seiten nutzen die normalen Tailwind-Farben (neutral, amber);
 * hier bekommen diese Namen innerhalb der Seite neue Werte. Backoffice und Team-App bleiben unberührt.
 */
export function themeVars(d: Design, background = d.background): Record<string, string> {
  const v: Record<string, string> = {};
  const bg = rgb(background);
  const accent = rgb(d.accent);
  const light = pole(bg) === BLACK;
  const set = (name: string, c: Rgb) => { v[`--color-${name}`] = toHex(c); };

  v["--ff-bg"] = background;
  v["--ff-accent"] = d.accent;
  v["--ff-on-accent"] = toHex(pole(accent));
  v.colorScheme = light ? "light" : "dark";

  if (background !== DEFAULT_BACKGROUND) {
    const ink = pole(bg);
    const step = light ? { 800: 0.09, 700: 0.18, 600: 0.32, 500: 0.58, 400: 0.68, 300: 0.8, 200: 0.87, 100: 0.93 } : { 800: 0.12, 700: 0.22, 600: 0.34, 500: 0.52, 400: 0.68, 300: 0.83, 200: 0.9, 100: 0.96 };
    // Karten und Eingabefelder: auf hellen Seiten weiß, auf dunklen etwas heller als der Hintergrund
    const card = mix(bg, WHITE, light ? 0.8 : 0.06);
    set("neutral-950", bg);
    set("neutral-900", card);
    for (const [k, p] of Object.entries(step)) set(`neutral-${k}`, Number(k) >= 600 ? mix(bg, ink, p) : readable(mix(bg, ink, p), bg, 4.5));
  }
  if (background !== DEFAULT_BACKGROUND || d.accent !== DEFAULT_ACCENT) {
    const deep = light ? WHITE : BLACK;
    const ink = light ? BLACK : WHITE;
    set("amber-500", accent);
    set("amber-400", readable(accent, bg, 4.5));
    set("amber-300", readable(mix(accent, ink, 0.25), bg, 5));
    set("amber-200", readable(mix(accent, ink, 0.5), bg, 7));
    set("amber-100", readable(mix(accent, ink, 0.7), bg, 7));
    set("amber-600", mix(accent, deep, 0.2));
    set("amber-700", mix(accent, deep, 0.35));
    set("amber-950", mix(accent, deep, 0.75));
  }
  // Schwarz steht auf diesen Seiten nur auf Flächen in der Akzentfarbe
  v["--color-black"] = v["--ff-on-accent"];
  if (light) {
    Object.assign(v, {
      "--color-red-300": "#b91c1c", "--color-red-400": "#b91c1c",
      "--color-emerald-300": "#065f46", "--color-emerald-400": "#047857",
      "--color-sky-950": "#e0f2fe", "--color-sky-700": "#7dd3fc", "--color-sky-600": "#38bdf8", "--color-sky-300": "#075985", "--color-sky-200": "#0c4a6e", "--color-sky-100": "#0c4a6e",
    });
  }
  if (d.corners !== "normal") {
    const r = d.corners === "eckig" ? ["0px", "0px", "0px", "0px"] : ["0.5rem", "0.75rem", "1rem", "1.5rem"];
    ["sm", "md", "lg", "xl"].forEach((k, i) => { v[`--radius-${k}`] = r[i]; });
  }
  const f = FONTS[d.font];
  if (f.body) v.fontFamily = f.body;
  if (f.head) v["--ff-head"] = f.head;
  return v;
}
