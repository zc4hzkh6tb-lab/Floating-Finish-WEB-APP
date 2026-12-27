// Aufbau des Backoffice-Menüs: Hauptmenü für die tägliche Arbeit, Einstellungen als eigener Bereich mit eigenem Menü.
import { areaForPath, type Perms } from "./perms";

export type NavItem = { href: string; label: string };
export type NavGroup = { id: string; title: string; items: NavItem[] };

const g = (id: string, title: string, ...items: [href: string, label: string][]): NavGroup => ({ id, title, items: items.map(([href, label]) => ({ href: `/backoffice${href}`, label })) });

export const MAIN_NAV: NavGroup[] = [
  g("auftraege", "Aufträge", ["", "Alle offenen"], ["?phase=anfragen", "Anfragen"], ["?phase=angebote", "Angebote"], ["?phase=auftraege", "Aufträge"], ["/aufgaben", "Wiedervorlagen"], ["?phase=archiv", "Archiv"], ["?phase=controlling", "Controlling"]),
  g("planung", "Planung", ["/kalender", "Kalender"], ["/dispo", "Dispo"], ["/personal/planer", "Crew-Planer"], ["/termine", "Serientermine"], ["/karte", "Karte"]),
  g("material", "Material & Lager", ["/inventar", "Inventar"], ["/inventar/tabelle", "Artikeltabelle"], ["/inventar/sets", "Sets & feste Einheiten"], ["/inventar/standorte", "Lagerorte & Verteilung"], ["/inventar/platzhalter", "Platzhalter-Geräte"], ["/anlagen", "Anlagen"], ["/fahrzeuge", "Fahrzeuge"], ["/inventar/pruefungen", "Prüfungen"], ["/inventar/schaeden", "Schäden"], ["/inventar/kategorien", "Artikelkategorien"]),
  g("vorlagen", "Vorlagen", ["/vorlagen", "Event-Vorlagen"], ["/plaene", "Plan-Vorlagen"], ["/daten/checklisten", "Checklisten-Vorlagen"], ["/daten/beistellungen", "Beistellungen"]),
  g("kontakte", "Kontakte", ["/veranstalter", "Veranstalter"], ["/daten/locations", "Locations"], ["/daten/lieferanten", "Lieferanten"]),
  g("finanzen", "Finanzen", ["/kalkulation", "Kostenrechner"], ["/rechnungen", "Rechnungen & offene Posten"], ["/personal/honorare", "Honorare"], ["/auswertungen", "Auswertungen"]),
];

export const SETTINGS_NAV: NavGroup[] = [
  g("firma", "Firma", ["/einstellungen", "Firmendaten & Texte"], ["/einstellungen/mappe", "Dokumente & Mappe"], ["/daten/kalendergruppen", "Kalendergruppen"]),
  g("mitarbeiter", "Mitarbeiter", ["/personal", "Mitarbeiterverwaltung"], ["/teams", "Kamerateams"], ["/daten/positionen", "Positionen"], ["/daten/qualifikationen", "Qualifikationen"], ["/daten/fuehrerscheine", "Führerscheine"]),
  g("zugaenge", "Zugänge", ["/nutzer", "Nutzer & Zugänge"], ["/nutzer?tab=genehmigungen", "Genehmigungen"]),
  g("buchung", "Buchungsseite", ["/gestaltung", "Gestaltung"], ["/stammdaten/pakete", "Pakete"], ["/stammdaten/addons", "Add-ons"], ["/stammdaten/addon-anlagen", "Add-ons je Anlage"], ["/daten/regeln", "Regeln"], ["/stammdaten/serien", "Serien"], ["/stammdaten/klassen", "Klassen"], ["/daten/led-bespielung", "LED-Bespielung"], ["/stammdaten/led-groessen", "LED-Größen"], ["/fragen", "Eigene Fragen"], ["/stammdaten/texte", "Buchungstexte"]),
  g("plan", "Plan-Editor", ["/daten/plan-symbole", "Plan-Symbole"], ["/plaene/sets", "Symbol-Sets"]),
];

/** Nur Einträge, die der Nutzer sehen darf; leere Gruppen fallen weg. */
export function visibleNav(nav: NavGroup[], perms: Perms, admin: boolean): NavGroup[] {
  return nav
    .map((x) => ({ ...x, items: x.items.filter(({ href }) => { const a = areaForPath(href); return a === null || (a === "system" ? admin : perms[a] !== "NONE"); }) }))
    .filter((x) => x.items.length);
}

/** Seiten ohne eigenen Menüpunkt gehören zu dieser Gruppe. */
const OWNER: [prefix: string, groupId: string][] = [["/backoffice/anfragen", "auftraege"], ["/backoffice/angebote", "auftraege"], ["/backoffice/dokumente", "auftraege"], ["/backoffice/schnellanfrage", "auftraege"]];

/** Menüpunkt und Gruppe zur aktuellen Adresse. Der längste passende Pfad gewinnt, dann passende Parameter. */
export function locate(path: string, search: URLSearchParams): { settings: boolean; group?: string; href?: string } {
  let best: { settings: boolean; group: string; href: string; score: number } | undefined;
  for (const [nav, settings] of [[MAIN_NAV, false], [SETTINGS_NAV, true]] as const)
    for (const group of nav)
      for (const { href } of group.items) {
        const [p, q] = href.split("?");
        if (path !== p && (p === "/backoffice" || !path.startsWith(`${p}/`))) continue;
        const params = [...new URLSearchParams(q ?? "")];
        if (params.some(([k, v]) => search.get(k) !== v)) continue;
        const score = p.length * 10 + params.length;
        if (!best || score > best.score) best = { settings, group: group.id, href, score };
      }
  if (best) return best;
  const owner = OWNER.find(([p]) => path === p || path.startsWith(`${p}/`));
  return { settings: false, group: owner?.[1] };
}
