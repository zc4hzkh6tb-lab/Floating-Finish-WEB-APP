// Aufbau des Backoffice-Menüs: Hauptmenü für die tägliche Arbeit, Einstellungen als eigener Bereich mit eigenem Menü.
// Zusammengehörige Seiten teilen sich einen Menüpunkt und stehen auf der Seite als Reiter nebeneinander.
import { areaForPath, type Perms } from "./perms";

export type NavTab = { href: string; label: string };
/** ownTabs: Die Seite zeichnet ihre Reiter selbst (z. B. die Phasen der Jobliste). */
export type NavItem = NavTab & { tabs: NavTab[]; ownTabs?: boolean };
/** Eine Gruppe mit nur einem Eintrag erscheint im Menü als einfacher Punkt. */
export type NavGroup = { id: string; title: string; items: NavItem[] };

type T = [href: string, label: string];
const tab = ([href, label]: T): NavTab => ({ href: `/backoffice${href}`, label });
/** Menüpunkt. Ohne eigene Reiter ist er zugleich die Seite. */
const i = (label: string, first: T | string, ...rest: T[]): NavItem => {
  const tabs = [typeof first === "string" ? ([first, label] as T) : first, ...rest].map(tab);
  return { label, href: tabs[0].href, tabs };
};
const own = (item: NavItem): NavItem => ({ ...item, ownTabs: true });
const g = (id: string, title: string, ...items: NavItem[]): NavGroup => ({ id, title, items });

export const MAIN_NAV: NavGroup[] = [
  g("auftraege", "Aufträge",
    own(i("Jobs", ["", "Alle Jobs"], ["?phase=anfragen", "Anfragen"], ["?phase=angebote", "Angebote"], ["?phase=auftraege", "Aufträge"], ["?phase=archiv", "Archiv"], ["?phase=controlling", "Controlling"])),
    i("Wiedervorlagen", "/aufgaben")),
  g("planung", "Planung",
    i("Kalender", ["/kalender", "Kalender"], ["/termine", "Serientermine"], ["/karte", "Karte"]),
    i("Material-Dispo", "/dispo"),
    i("Crew-Planer", "/personal/planer"),
    i("Checklisten", ["/checklisten", "Stand je Job"], ["/daten/checklisten", "Vorlagen"])),
  g("material", "Material & Lager",
    i("Inventar", ["/inventar", "Inventarliste"], ["/inventar/tabelle", "Artikeltabelle & CSV"], ["/inventar/kategorien", "Kategorien"]),
    i("Lagerorte", ["/inventar/standorte", "Lagerorte & Verteilung"], ["/inventar/personen", "Bei Personen"]),
    i("Sets & Anlagen", ["/inventar/sets", "Sets & feste Einheiten"], ["/anlagen", "Anlagen"], ["/inventar/platzhalter", "Platzhalter-Geräte"]),
    i("Prüfungen & Schäden", ["/inventar/pruefungen", "Prüfungen"], ["/inventar/schaeden", "Schäden"]),
    i("Fahrzeuge", "/fahrzeuge")),
  g("finanzen", "Finanzen",
    i("Rechnungen", ["/rechnungen", "An Kunden"], ["/eingangsrechnungen", "Eingangsrechnungen"]),
    i("Honorare", "/personal/honorare"),
    own(i("Kostenrechner", "/kalkulation")),
    i("Materialkosten & Abos", ["/materialkosten", "Materialkosten"], ["/materialkosten/abos", "Abos"]),
    i("Auswertungen", "/auswertungen")),
  g("vorlagen", "Vorlagen", i("Vorlagen", ["/vorlagen", "Event-Vorlagen"], ["/plaene", "Plan-Vorlagen"], ["/daten/beistellungen", "Beistellungen"])),
  g("kontakte", "Kontakte", i("Kontakte", ["/veranstalter", "Veranstalter"], ["/daten/locations", "Locations"], ["/daten/lieferanten", "Lieferanten"])),
  // eigene Verwaltung außerhalb des Backoffice, hier steht nur der Weg dorthin
  g("werbung", "Werbungstool ↗", { label: "Werbungstool ↗", href: "/werbetool", tabs: [{ href: "/werbetool", label: "Werbungstool" }] }),
];

export const SETTINGS_NAV: NavGroup[] = [
  g("firma", "Allgemein",
    i("Firmendaten & Texte", "/einstellungen"),
    i("Gestaltung", ["/gestaltung", "Kundenseiten"], ["/einstellungen/dokumente", "Dokumente & PDFs"]),
    i("Schadensmeldungen", "/einstellungen/schaeden"),
    i("Datensicherung", "/sicherung"),
    i("Kalendergruppen", "/daten/kalendergruppen"),
    i("Plan-Symbole", ["/daten/plan-symbole", "Plan-Symbole"], ["/plaene/sets", "Symbol-Sets"])),
  g("mitarbeiter", "Mitarbeiter",
    i("Mitarbeiter", ["/personal", "Mitarbeiter"], ["/personal/hinweis", "Hinweis in der App"]),
    i("Kamerateams", "/teams"),
    i("Positionen & Nachweise", ["/daten/positionen", "Positionen"], ["/daten/qualifikationen", "Qualifikationen"], ["/daten/fuehrerscheine", "Führerscheine"]),
    own(i("Zugänge & Rechte", ["/nutzer", "Zugänge & Rechte"], ["/nutzer?tab=genehmigungen", "Genehmigungen"]))),
  g("buchung", "Buchungsseite",
    i("Pakete", "/stammdaten/pakete"),
    i("Add-ons & Regeln", ["/stammdaten/addons", "Add-ons"], ["/stammdaten/addon-anlagen", "Add-ons je Anlage"], ["/daten/regeln", "Regeln"]),
    i("Serien & Klassen", ["/stammdaten/serien", "Serien"], ["/stammdaten/klassen", "Klassen"]),
    i("LED-Wand", ["/stammdaten/led-groessen", "LED-Größen"], ["/daten/led-bespielung", "LED-Bespielung"]),
    i("Texte & Fragen", ["/stammdaten/texte", "Buchungstexte"], ["/fragen", "Eigene Fragen"])),
];

export const mayOpen = (href: string, perms: Perms, admin: boolean) => {
  const a = areaForPath(href);
  return a === null || (a === "system" ? admin : perms[a] !== "NONE");
};

/** Nur Einträge und Reiter, die der Nutzer sehen darf; leere Gruppen fallen weg. */
export function visibleNav(nav: NavGroup[], perms: Perms, admin: boolean): NavGroup[] {
  return nav
    .map((x) => ({ ...x, items: x.items.map((it) => ({ ...it, tabs: it.tabs.filter((t) => mayOpen(t.href, perms, admin)) })).filter((it) => it.tabs.length).map((it) => ({ ...it, href: it.tabs[0].href })) }))
    .filter((x) => x.items.length);
}

/** Angepinnte Seite im Schnellzugriff eines Nutzers. */
export type Favorite = { href: string; label: string };
export const MAX_FAVORITES = 15;

/** Prüft die gespeicherte Liste: nur Backoffice-Adressen, keine doppelten. */
export function cleanFavorites(v: unknown): Favorite[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  return v
    .flatMap((x) => {
      const { href, label } = (x ?? {}) as Partial<Favorite>;
      if (typeof href !== "string" || typeof label !== "string" || !/^\/backoffice([/?][\w\-/?=&%.]*)?$/.test(href) || href.length > 200 || !label.trim() || seen.has(href)) return [];
      seen.add(href);
      return [{ href, label: label.trim().slice(0, 60) }];
    })
    .slice(0, MAX_FAVORITES);
}

/** Seiten ohne eigenen Menüpunkt gehören zu dieser Gruppe. */
const OWNER: [prefix: string, groupId: string][] = [["/backoffice/anfragen", "auftraege"], ["/backoffice/angebote", "auftraege"], ["/backoffice/dokumente", "auftraege"], ["/backoffice/schnellanfrage", "auftraege"]];

type Here = { settings: boolean; group?: string; item?: NavItem; tab?: NavTab; exact?: boolean };

/** Menüpunkt, Reiter und Gruppe zur aktuellen Adresse. Der längste passende Pfad gewinnt, dann passende Parameter. */
export function locate(path: string, search: URLSearchParams): Here {
  let best: (Here & { score: number }) | undefined;
  for (const [nav, settings] of [[MAIN_NAV, false], [SETTINGS_NAV, true]] as const)
    for (const group of nav)
      for (const item of group.items)
        for (const t of item.tabs) {
          const [p, q] = t.href.split("?");
          if (path !== p && (p === "/backoffice" || !path.startsWith(`${p}/`))) continue;
          const params = [...new URLSearchParams(q ?? "")];
          if (params.some(([k, v]) => search.get(k) !== v)) continue;
          const score = p.length * 10 + params.length;
          if (!best || score > best.score) best = { settings, group: group.id, item, tab: t, exact: path === p, score };
        }
  if (best) return best;
  const owner = OWNER.find(([p]) => path === p || path.startsWith(`${p}/`));
  return { settings: false, group: owner?.[1] };
}
