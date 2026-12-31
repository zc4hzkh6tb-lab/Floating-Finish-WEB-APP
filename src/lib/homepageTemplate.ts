import { newBlock, type Block, type BlockType, type Design, type Item, type Value } from "./design";

// Die Startseite als Homepage: zuerst das Angebot, dann wer dahinter steht. Gilt, solange im Baukasten keine eigene
// Gestaltung veröffentlicht ist, und lässt sich dort als Vorlage laden. Die Kennungen dienen als Ziele im Menü (/#angebot).
// Abschnitte ohne Inhalt (Livestream, Team, Sponsor, Partner, Kanäle) erscheinen von selbst, sobald etwas eingetragen ist.

const block = (id: string, type: BlockType, data: Record<string, Value>, tone = "normal"): Block => {
  const b = newBlock(type, id);
  return { ...b, tone, data: { ...b.data, ...data } };
};
const card = (title: string, text: string, icon = ""): Item => ({ image: "", icon, title, text, url: "" });
const question = (title: string, text: string): Item => ({ title, text });
const book: Item = { label: "Stream buchen", url: "/buchen" };
const quick: Item = { label: "Schnellanfrage", url: "/buchen/schnell" };

export const HOMEPAGE_MENU: Item[] = [
  { label: "Angebot", url: "/#angebot" },
  { label: "Livestream", url: "/#live" },
  { label: "Über uns", url: "/#ueber-uns" },
  { label: "Sponsor werden", url: "/#sponsor" },
  book,
];

/** Texte für die Startpakete, solange in den Stammdaten noch „Platzhalter: …“ steht. */
const PACKAGE_TEXTS: Record<string, string> = {
  BASIS: "Für kleinere Veranstaltungen: deine Läufe live im Netz, mit wenigen Kameras und schnellem Aufbau.",
  STANDARD: "Für die typische Pulling-Veranstaltung: mehrere Blickwinkel, damit Start, Lauf und Ziel gut zu sehen sind.",
  PREMIUM: "Für große Veranstaltungen: die meisten Kameras und das volle Programm rund um die Bahn.",
};
export const packageText = (code: string, description: string | null) => (/^Platzhalter\b/i.test(description ?? "") ? (PACKAGE_TEXTS[code] ?? "") : description);

/** Ein vorhandenes Titelbild bleibt erhalten. */
export function homepageBlocks(current: Block[]): Block[] {
  const image = current.find((b) => b.type === "hero")?.data.image ?? "";
  return [
    block("titel", "hero", {
      image,
      motif: "bahn",
      look: "plakat",
      height: "gross",
      big: "ja",
      kicker: "Livestream für Tractor Pulling",
      title: "Dein Pulling. Live für alle.",
      text: "Wir übertragen deine Veranstaltung live ins Netz und bringen Kameras, Technik und Team mit. Du kümmerst dich um die Bahn, wir uns um das Bild.",
      buttons: [book, quick],
    }),
    block("angebot", "packages", { title: "Wähl dein Paket", text: "Jedes Paket kannst du für jeden Veranstaltungstag einzeln erweitern. Die Anfrage ist unverbindlich, danach bekommst du ein Angebot von uns." }),
    block("extras", "cards", {
      title: "Das kannst du dazubuchen",
      text: "Mehr Bild für die Zuschauer zu Hause, mehr Show an der Bahn und mehr Platz für deine Sponsoren.",
      items: [
        card("LED-Wand", "Das Livebild groß an der Bahn. In den Pausen laufen dort auf Wunsch deine Werbepartner.", "led"),
        card("Mehr Kameras", "Drohne, Mobilkamera, Kamerakran oder eine Kamera direkt am Bremswagen.", "kamera"),
        card("Sprecher und Interviews", "Zusätzliche Stimmen am Mikrofon und Gespräche aus dem Fahrerlager.", "mikro"),
        card("Ergebnisse im Bild", "Die Ergebnisse live im Stream, dazu Einblendungen mit den Logos deiner Sponsoren.", "grafik"),
        card("Clips und Aufzeichnung", "Ein Highlight-Clip für danach und die ganze Übertragung zum Herunterladen.", "clip"),
        card("Social Media", "Wir betreuen deine Kanäle direkt von der Veranstaltung aus.", "handy"),
      ],
    }, "abgesetzt"),
    block("ablauf", "cards", {
      title: "In drei Schritten live",
      steps: "ja",
      items: [
        card("Anfrage senden", "Termin, Ort und Paket auswählen. Was noch offen ist, klären wir gemeinsam."),
        card("Angebot bestätigen", "Du bekommst dein Angebot online, schaust es in Ruhe durch und bestätigst es dort."),
        card("Live gehen", "Wir bauen auf, übertragen deine Veranstaltung und bauen danach wieder ab."),
      ],
    }),
    block("live", "live", { title: "Livestream" }, "abgesetzt"),
    block("ueber-uns", "imageText", {
      side: "rechts",
      motif: "regie",
      title: "Das ist Floating Finish",
      text: "Tractor Pulling lebt von Lärm, Dreck und den letzten Metern vor dem Full Pull. Genau das bringen wir zu denen, die nicht an der Bahn stehen können.\n\nMehrere Kameras zeigen den Lauf aus verschiedenen Blickwinkeln. In der Bildregie wird daraus eine Übertragung, mit Sprecher, Ton und Einblendungen.",
    }),
    block("rollen", "cards", {
      title: "Wer an der Bahn dabei ist",
      text: "Für jede Veranstaltung stellen wir das passende Team zusammen. Dafür arbeiten wir auch mit selbstständigen Fachleuten.",
      items: [
        card("Bildregie", "Entscheidet in jedem Moment, welche Kamera zu sehen ist.", "regie"),
        card("Kamera", "Hält auf den Start, den Lauf und die Gesichter danach.", "kamera"),
        card("Ton und Sprecher", "Erklären den Zuschauern, was auf der Bahn passiert.", "ton"),
        card("Technik", "Baut auf, verkabelt und behält die Übertragung im Blick.", "technik"),
      ],
    }, "abgesetzt"),
    block("team", "team", { title: "Menschen hinter dem Bild", text: "Einige der Fachleute, mit denen wir arbeiten, stellen wir hier vor." }),
    block("sponsor", "cta", {
      title: "Sponsor werden",
      text: "Zeig deine Marke im Livestream, auf der LED-Wand oder hier auf der Seite. Sag uns, was du dir vorstellst, dann schicken wir dir passende Möglichkeiten.",
      buttons: [{ label: "Sponsoring anfragen", url: "" }],
    }, "akzent"),
    block("partner", "logos", { title: "Unsere Partner" }),
    block("fragen", "faq", {
      title: "Häufige Fragen",
      items: [
        question("Ist meine Anfrage schon verbindlich?", "Nein. Verbindlich wird es erst, wenn du unser Angebot bestätigst."),
        question("Was kostet ein Stream?", "Das hängt von Paket, Dauer und Extras ab. Die Euro-Zeichen an den Paketen geben dir eine grobe Richtung, der genaue Preis steht in deinem Angebot."),
        question("Kann ich einzelne Tage unterschiedlich buchen?", "Ja. Extras wählst du für jeden Veranstaltungstag einzeln."),
        question("Für welche Serien kann ich anfragen?", "In der Anfrage kannst du DTTO, NTTM, ETPC, Gardenpulling und ATPI auswählen. Veranstaltungen ohne Serie sind genauso möglich."),
        question("Ich weiß noch nicht genau, was ich brauche. Was nun?", "Nimm die Schnellanfrage. Wir melden uns und stellen das Passende mit dir zusammen."),
      ],
    }),
    block("kanaele", "social", { title: "Folge uns" }),
    block("abschluss", "cta", { title: "Bereit für deinen Stream?", text: "Sag uns, wann und wo gezogen wird. Den Rest planen wir mit dir zusammen.", buttons: [book, quick] }, "abgesetzt"),
  ];
}

/** Startwerte der Kundenseiten mit der Homepage als Startseite. Eigene Titeltexte aus den Buchungstexten bleiben gültig. */
export function withHomepage(d: Design, own: Record<string, string>): Design {
  const start = homepageBlocks([]);
  Object.assign(start[0].data, own);
  return { ...d, menu: HOMEPAGE_MENU, pages: { ...d.pages, start } };
}
