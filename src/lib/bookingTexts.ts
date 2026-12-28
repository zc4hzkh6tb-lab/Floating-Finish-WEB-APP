// Texte der Buchungsseite mit Standardwerten. Im Backoffice unter „Buchungstexte“ änderbar.
// Platzhalter in geschweiften Klammern, z. B. {anzahl}, werden beim Anzeigen ersetzt.

export type BookingTextDef = {
  group: string;
  label: string;
  def: string;
  long?: boolean;
  /** darf leer sein und wird dann ausgeblendet */
  optional?: boolean;
  /** Schlüssel in der Tabelle Setting, falls der Text schon früher unter „Einstellungen“ stand */
  legacyKey?: string;
};

const G = {
  start: "Startseite",
  va: "Schritt „Veranstaltung“",
  kontakt: "Schritt „Veranstaltung“: Rechnung und Kontakte",
  setup: "Schritt „Grundsetup“",
  kamera: "Schritt „Kameras“",
  addons: "Schritte „Add-ons“ und „Sonstiges“",
  led: "Schritt „LED-Wand“",
  bedarf: "LED-Wand: Das wird vor Ort benötigt",
  ende: "Zusammenfassung und Danke-Seite",
  schnell: "Schnellanfrage",
};

export const BOOKING_TEXTS = {
  start_oberzeile: { group: G.start, label: "Zeile über dem Titel", def: "Livestream für Tractor Pulling", optional: true },
  start_titel: { group: G.start, label: "Titel", def: "Deine Veranstaltung live übertragen" },
  start_text: { group: G.start, label: "Text", def: "Setup wählen, Add-ons pro Tag dazubuchen, Anfrage senden. Wir planen den Rest.", long: true, optional: true },

  va_schritt: { group: G.va, label: "Name des Schritts", def: "Veranstaltung" },
  va_titel: { group: G.va, label: "Überschrift", def: "Infos zur Veranstaltung" },
  va_einleitung: { group: G.va, label: "Einleitung", def: "", long: true, optional: true },
  va_veranstalter: { group: G.va, label: "Feld Veranstalter", def: "Veranstalter" },
  va_name: { group: G.va, label: "Feld Name der VA", def: "Name der VA" },
  va_ort: { group: G.va, label: "Feld Ort", def: "Ort / Adresse" },

  rechnung_titel: { group: G.kontakt, label: "Rechnung: Überschrift", def: "Rechnungsanschrift und Ansprechpartner für Finanzen" },
  rechnung_text: { group: G.kontakt, label: "Rechnung: Erklärung", def: "", long: true, optional: true },
  rechnung_name: { group: G.kontakt, label: "Rechnung: Feld Empfänger", def: "Rechnungsempfänger (Firma, Verein oder Name)" },
  rechnung_ust: { group: G.kontakt, label: "Rechnung: Feld Umsatzsteuer-ID", def: "Umsatzsteuer-ID (falls vorhanden)" },
  rechnung_kontakt: { group: G.kontakt, label: "Rechnung: Feld Ansprechpartner", def: "Ansprechpartner für Finanzen" },
  vorort_titel: { group: G.kontakt, label: "Vor Ort: Überschrift", def: "Ansprechpartner vor Ort" },
  vorort_text: { group: G.kontakt, label: "Vor Ort: Erklärung", def: "", long: true, optional: true },
  vorort_gleich: { group: G.kontakt, label: "Vor Ort: Kästchen", def: "Der Ansprechpartner ist bei beiden gleich" },
  kontakt_name: { group: G.kontakt, label: "Feld Name", def: "Name" },
  va_email: { group: G.kontakt, label: "Feld E-Mail", def: "E-Mail" },
  kontakt_telefon: { group: G.kontakt, label: "Feld Telefon", def: "Telefon" },
  weitere_titel: { group: G.kontakt, label: "Weitere Kontakte: Überschrift", def: "Weitere Kontakte (optional)" },
  weitere_text: { group: G.kontakt, label: "Weitere Kontakte: Erklärung", def: "Zum Beispiel der Elektriker, damit wir Technikfragen direkt klären können.", long: true, optional: true },
  weitere_aufgaben: { group: G.kontakt, label: "Weitere Kontakte: Aufgaben zur Auswahl, eine je Zeile („Sonstiges“ kommt automatisch dazu)", def: "Elektriker\nLokaler Veranstaltungstechniker\nBahnverantwortlicher\nVeranstaltungsleitung\nInternet und Netzwerk\nWerbung und Sponsoren", long: true },

  va_tage: { group: G.va, label: "Überschrift Tage", def: "VA-Tage und Uhrzeiten" },
  va_subvention_offen: {
    group: G.va,
    label: "Derselbe Hinweis, wenn die Subvention noch in keinem Paketpreis steckt (z. B. nur am zweiten Tag): {verband}",
    def: "Dein Livestream wird von {verband} bezuschusst. Die Subvention ziehen wir im Angebot ab.",
    long: true,
    optional: true,
  },
  va_andere_serie: { group: G.va, label: "Feld andere Serie", def: "Andere Serie oder Läufe ohne Serie (optional)" },
  va_andere_serie_beispiel: { group: G.va, label: "Beispiel im Feld andere Serie", def: "z. B. regionaler Cup oder Showläufe", optional: true },
  va_serie_tag: { group: G.va, label: "Frage je Tag", def: "Welche Meisterschaft wird gefahren?" },
  va_serie_keine: { group: G.va, label: "Auswahl ohne Meisterschaft", def: "Keine davon" },
  va_vorgaben: { group: G.va, label: "Überschrift über den Vorgaben einer Meisterschaft: {serie}", def: "Vorgaben {serie}" },
  va_subvention: {
    group: G.va,
    label: "Hinweis, sobald eine Meisterschaft mit Subvention gewählt ist: {verband}",
    def: "Dein Livestream wird von {verband} bezuschusst. Die Subvention ist in den Preisen für dich schon berücksichtigt.",
    long: true,
    optional: true,
  },
  va_notizen: { group: G.va, label: "Feld Nachricht", def: "Was möchtest du uns noch mitgeben? (optional)" },
  va_notizen_beispiel: { group: G.va, label: "Beispiel im Feld Nachricht", def: "Alles, was wir für die Planung wissen sollten", optional: true },

  setup_schritt: { group: G.setup, label: "Name des Schritts", def: "Grundsetup" },
  setup_titel: { group: G.setup, label: "Überschrift", def: "Grundsetup" },
  setup_einleitung: { group: G.setup, label: "Einleitung", def: "Aus deinen Angaben empfehlen wir ein Grundpaket. Du kannst auch ein anderes wählen.", long: true, optional: true },
  setup_perspektiven: { group: G.setup, label: "Frage Perspektiven", def: "Wie viele Perspektiven?" },
  setup_sprecher: { group: G.setup, label: "Frage Sprecher", def: "Wie viele Sprecher?" },
  setup_groesster_tag: {
    group: G.setup,
    label: "Hinweis, wenn ein Tag mehr Technik braucht als die anderen: {tag}, {paketname}",
    def: "Der aufwendigste Tag ist {tag}. Dafür ist mindestens das Paket {paketname} nötig. Es gilt für die ganze Veranstaltung, weil wir über Nacht nicht umbauen.",
    long: true,
    optional: true,
  },
  setup_subvention: { group: G.setup, label: "Am Paketpreis, wenn die Subvention eingerechnet ist: {verband}", def: "Subvention von {verband} schon eingerechnet" },
  setup_subvention_tage: { group: G.setup, label: "Am Paketpreis bei mehreren Tagen, wenn die Subvention eingerechnet ist: {verband}", def: "Preis für den ersten Tag mit Subvention, die weiteren Tage rechnen wir im Angebot ab" },
  setup_subvention_offen: { group: G.setup, label: "Am Paketpreis, wenn die Subvention noch nicht eingerechnet ist: {verband}", def: "Die Subvention von {verband} ziehen wir im Angebot ab" },
  setup_subvention_betrag: { group: G.setup, label: "Betrag am Paket, nur wenn unter „Serien“ eingeschaltet: {verband}, {betrag}", def: "Zuschuss für die ganze Veranstaltung: {betrag}", optional: true },
  setup_zuschuss_titel: { group: G.setup, label: "Aufstellung der Zuschüsse: Überschrift", def: "So wird dein Stream bezuschusst" },
  setup_zuschuss_summe: { group: G.setup, label: "Aufstellung der Zuschüsse: Summe", def: "Zuschuss insgesamt" },
  setup_eigenes_angebot: {
    group: G.setup,
    label: "Hinweis bei eigenem Angebot",
    def: "Für diese Kombination erstellen wir dir ein individuelles Angebot. Bitte fülle trotzdem alle Angaben aus, damit wir gut planen können.",
    long: true,
    optional: true,
    legacyKey: "eigenes_angebot_hinweis",
  },

  kamera_schritt: { group: G.kamera, label: "Name des Schritts", def: "Kameras" },
  kamera_titel: { group: G.kamera, label: "Überschrift", def: "Zusätzliche Kameraperspektiven" },
  kamera_einleitung: { group: G.kamera, label: "Einleitung", def: "Alles ist für einzelne VA-Tage buchbar. Was im Paket enthalten ist, ist markiert. Nichts gefunden? Einfach weiter.", long: true, optional: true },
  kamera_zaehler: { group: G.kamera, label: "Kamera-Zähler: {gesamt}, {ziel}, {paket}, {zusatz}", def: "{gesamt} von {ziel} Kameras belegt" },
  kamera_zaehler_detail: { group: G.kamera, label: "Kamera-Zähler, zweite Zeile: {gesamt}, {ziel}, {paket}, {zusatz}, {frei}", def: "{paket} fest im Paket, {zusatz} dazugebucht, noch {frei} frei", optional: true },
  kamera_voll: { group: G.kamera, label: "Hinweis, wenn alle Kameras belegt sind: {ziel}", def: "Du hast {ziel} Kameras gewählt und alle sind belegt. Erhöhe die Anzahl oder wähle eine andere Kamera ab.", long: true },
  kamera_paketgrenze: { group: G.kamera, label: "Hinweis, wenn das Paket nicht mehr kann: {paketname}, {max}", def: "Das Paket {paketname} schafft höchstens {max} Kameras. Für mehr Kameras wähle bitte ein größeres Paket.", long: true },

  addon_schritt: { group: G.addons, label: "Add-ons: Name des Schritts", def: "Add-ons" },
  addon_titel: { group: G.addons, label: "Add-ons: Überschrift", def: "Add-ons" },
  addon_einleitung: { group: G.addons, label: "Add-ons: Einleitung", def: "Alles ist für einzelne VA-Tage buchbar. Was im Paket enthalten ist, ist markiert. Nichts gefunden? Einfach weiter.", long: true, optional: true },
  sonst_schritt: { group: G.addons, label: "Sonstiges: Name des Schritts (nur, wenn es keine Add-ons gibt)", def: "Sonstiges" },
  sonst_titel: { group: G.addons, label: "Sonstiges: Überschrift", def: "Sonstiges" },
  sonst_einleitung: { group: G.addons, label: "Sonstiges: Einleitung", def: "Alles ist für einzelne VA-Tage buchbar. Was im Paket enthalten ist, ist markiert. Nichts gefunden? Einfach weiter.", long: true, optional: true },

  led_schritt: { group: G.led, label: "Name des Schritts", def: "LED-Wand" },
  led_titel: { group: G.led, label: "Überschrift", def: "LED-Wand" },
  led_frage_quelle: { group: G.led, label: "Frage: Wer bringt die Wand?", def: "Wer bringt die LED-Wand mit?" },
  led_von_uns: { group: G.led, label: "Antwort „von uns“", def: "Ihr bringt sie mit" },
  led_von_uns_text: {
    group: G.led,
    label: "Erklärung „von uns“",
    def: "Wir bringen die LED-Wand mit: Wir liefern sie, bauen sie auf und ab und vermieten sie dir für deine Veranstaltung. Von dir brauchen wir nur die Stellfläche und den Strom, die Details siehst du weiter unten.",
    long: true,
    optional: true,
  },
  led_vom_kunden: { group: G.led, label: "Antwort „vom Kunden“", def: "Wir haben eine eigene Wand" },
  led_vom_kunden_text: {
    group: G.led,
    label: "Erklärung „vom Kunden“",
    def: "Du stellst die LED-Wand selbst, zum Beispiel über einen Verleih. Um Aufbau, Strom, Ballast und Sicherheit der Wand kümmerst du dich. Wir liefern dir vor Ort das Bildsignal für die Wand.",
    long: true,
    optional: true,
  },
  led_keine: { group: G.led, label: "Antwort „keine Wand“", def: "Keine LED-Wand" },
  led_keine_text: { group: G.led, label: "Erklärung „keine Wand“", def: "Es gibt vor Ort keine LED-Wand. Du kannst einfach weitergehen.", long: true, optional: true },
  led_frage_inhalt: { group: G.led, label: "Frage: Was läuft auf der Wand?", def: "Was soll auf der LED-Wand laufen?" },
  led_details: { group: G.led, label: "Überschrift Details", def: "Details zur Wand" },
  led_tage: { group: G.led, label: "Frage Tage", def: "An welchen Tagen?" },
  led_anzahl: { group: G.led, label: "Frage Anzahl", def: "Wie viele Wände?" },
  led_groesse: { group: G.led, label: "Feld Größe", def: "Größe" },
  led_platz: { group: G.led, label: "Frage Platzierung", def: "Wo soll die Wand stehen?" },
  led_staenderwerk: { group: G.led, label: "Frage Ständerwerk", def: "Hast du ein eigenes Ständerwerk für die Wand?" },
  led_staenderwerk_welches: { group: G.led, label: "Feld welches Ständerwerk", def: "Welches Ständerwerk?" },
  led_haftung_titel: { group: G.led, label: "Hinweis eigenes Ständerwerk: Überschrift", def: "Wichtig bei eigenem Ständerwerk" },
  led_haftung: {
    group: G.led,
    label: "Hinweis eigenes Ständerwerk: Haftung (wird mit der Anfrage gespeichert)",
    def: "Für Standsicherheit, Zustand und Eignung deines Ständerwerks bist du verantwortlich, auch für Ballast und nötige Nachweise. Für Schäden, die durch das Ständerwerk entstehen, haften wir nicht, soweit das gesetzlich zulässig ist.\nWir behalten uns vor, die LED-Wand nicht zu montieren, wenn geltende Regeln und Gesetze nicht eingehalten werden.",
    long: true,
  },
  led_haftung_ok: { group: G.led, label: "Hinweis eigenes Ständerwerk: Bestätigung", def: "Ich habe den Hinweis gelesen und bin einverstanden." },
  led_weitere: { group: G.led, label: "Überschrift weitere Optionen", def: "Weitere LED-Optionen" },

  led_bedarf_titel: { group: G.bedarf, label: "Überschrift", def: "Das wird vor Ort benötigt" },
  led_bedarf_strom: { group: G.bedarf, label: "Strom, wenn bei der Größe hinterlegt: {strom}, {anzahl}, {groesse}", def: "Strom je Wand: {strom}", optional: true },
  led_bedarf_strom_offen: { group: G.bedarf, label: "Strom, wenn nichts hinterlegt ist", def: "Ein Stromanschluss je Wand, die genaue Leistung nennen wir im Angebot", optional: true },
  led_bedarf_ballast: { group: G.bedarf, label: "Ballast, wenn bei der Größe hinterlegt: {ballast}, {anzahl}, {groesse}", def: "Ballast je Wand: {ballast}", optional: true },
  led_bedarf_ballast_offen: { group: G.bedarf, label: "Ballast, wenn nichts hinterlegt ist", def: "Ballast für die Ständerung, die genaue Menge nennen wir im Angebot", optional: true },
  led_bedarf_eigenes_staenderwerk: { group: G.bedarf, label: "Ballast bei eigenem Ständerwerk", def: "Ballast und Standsicherheit für dein eigenes Ständerwerk", optional: true },
  led_bedarf_flaeche: { group: G.bedarf, label: "Stellfläche: {anzahl}, {groesse}", def: "Ebene, befahrbare Stellfläche je Wand für {groesse} plus Anlieferung", optional: true },
  led_bedarf_kabel: { group: G.bedarf, label: "Kabelweg", def: "Kabelweg vom Regieplatz zu jeder Wand", optional: true },
  led_bedarf_bahnende: { group: G.bedarf, label: "Zusatz bei Platzierung am Bahnende", def: "Sicherheitsabstand am Bahnende mit der Rennleitung abstimmen", optional: true },

  ende_schritt: { group: G.ende, label: "Name des Schritts", def: "Zusammenfassung" },
  ende_titel: { group: G.ende, label: "Überschrift", def: "Zusammenfassung" },
  ende_einleitung: { group: G.ende, label: "Einleitung", def: "", long: true, optional: true },
  ende_led_von_uns: { group: G.ende, label: "LED-Wand „von uns“", def: "Kommt von Floating Finish" },
  ende_led_vom_kunden: { group: G.ende, label: "LED-Wand „vom Kunden“", def: "Stellst du selbst" },
  ende_led_keine: { group: G.ende, label: "LED-Wand „keine“", def: "Keine" },
  ende_senden: { group: G.ende, label: "Knopf zum Absenden", def: "Anfrage senden" },
  danke_titel: { group: G.ende, label: "Danke-Seite: Titel", def: "Danke für deine Anfrage!" },
  danke_text: { group: G.ende, label: "Danke-Seite: Text", def: "Wir melden uns mit einem Angebot bei dir.", long: true, optional: true },

  schnell_titel: { group: G.schnell, label: "Titel", def: "Schnellanfrage" },
  schnell_einleitung: { group: G.schnell, label: "Einleitung", def: "Wenig Zeit? Schick uns die wichtigsten Eckdaten, wir melden uns mit allen Details.", long: true, optional: true, legacyKey: "schnellanfrage_text" },
  schnell_link: { group: G.schnell, label: "Link zur ausführlichen Buchung", def: "Lieber alles im Detail angeben?" },
} satisfies Record<string, BookingTextDef>;

export type BookingTextKey = keyof typeof BOOKING_TEXTS;
export type BookingTexts = Record<BookingTextKey, string>;

export const bookingTextDbKey = (k: BookingTextKey) => (BOOKING_TEXTS[k] as BookingTextDef).legacyKey ?? `buchung.${k}`;

/** Ersetzt {platzhalter} durch Werte. Unbekannte Platzhalter bleiben stehen. */
export const fill = (text: string, vars: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
