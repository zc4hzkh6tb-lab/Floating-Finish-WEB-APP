import { newBlock, type Block, type BlockType, type Item, type Value } from "./design";

// Vorlage für die Startseite als Homepage: zuerst das Angebot, dann wer dahinter steht.
// Alle Texte lassen sich danach im Baukasten ändern. Die Kennungen dienen als Ziele im Menü (/#angebot).

const block = (id: string, type: BlockType, data: Record<string, Value>, tone = "normal"): Block => {
  const b = newBlock(type, id);
  return { ...b, tone, data: { ...b.data, ...data } };
};
const card = (title: string, text: string): Item => ({ image: "", title, text, url: "" });
const question = (title: string, text: string): Item => ({ title, text });
const book: Item = { label: "Stream buchen", url: "/buchen" };

export const HOMEPAGE_MENU: Item[] = [
  { label: "Angebot", url: "/#angebot" },
  { label: "Livestream", url: "/#live" },
  { label: "Über uns", url: "/#ueber-uns" },
  { label: "Sponsor werden", url: "/#sponsor" },
  book,
];

/** Ein vorhandenes Titelbild bleibt erhalten. */
export function homepageBlocks(current: Block[]): Block[] {
  const image = current.find((b) => b.type === "hero")?.data.image ?? "";
  return [
    block("titel", "hero", {
      image,
      height: "gross",
      big: "ja",
      kicker: "Livestream für Tractor Pulling",
      title: "Deine Veranstaltung live übertragen",
      text: "Wir bringen Kameras, Technik und Team mit. Du wählst das Paket, wir übernehmen die Übertragung.",
      buttons: [book, { label: "Schnellanfrage", url: "/buchen/schnell" }],
    }),
    block("angebot", "packages", { title: "Pakete für deine Veranstaltung", text: "Jedes Paket lässt sich pro Veranstaltungstag erweitern. Nach deiner Anfrage bekommst du ein Angebot von uns." }),
    block("extras", "cards", {
      title: "Dazu buchbar",
      items: [
        card("LED-Wand", "Das Livebild groß vor Ort, auf Wunsch mit eigener Werbung in den Pausen."),
        card("Mehr Kameras", "Drohne, Mobilkamera, Kamerakran, Bremswagen- oder Onboard-Kamera."),
        card("Sprecher und Interviews", "Zusätzliche Sprecher und Stimmen aus dem Fahrerlager."),
        card("Ergebnisse im Bild", "Live-Ergebnisse, Grafiken und Einblendungen für eure Sponsoren."),
        card("Clips und Aufzeichnung", "Highlight-Clip nach der Veranstaltung und die Aufzeichnung zum Download."),
        card("Social Media", "Betreuung eurer Kanäle direkt von der Veranstaltung."),
      ],
    }, "abgesetzt"),
    block("ablauf", "cards", {
      title: "So kommst du zum Stream",
      items: [
        card("Anfrage senden", "Termin, Ort und Paket auswählen. Was noch offen ist, klären wir danach."),
        card("Angebot bestätigen", "Du bekommst das Angebot online und bestätigst es dort."),
        card("Live gehen", "Wir bauen auf, übertragen deine Veranstaltung und bauen wieder ab."),
      ],
    }),
    block("live", "live", { title: "Livestream" }, "abgesetzt"),
    block("ueber-uns", "imageText", {
      side: "rechts",
      title: "Das ist Floating Finish",
      text: "Wir übertragen Tractor Pulling live, vom Aufbau an der Bahn bis zum fertigen Bild im Stream.\n\nFür jede Veranstaltung stellen wir ein Team aus Fachleuten für Kamera, Ton, Regie und Technik zusammen.",
    }),
    block("team", "team", { title: "Menschen hinter dem Bild", text: "Bei unseren Produktionen arbeiten wir mit selbstständigen Fachleuten zusammen. Einige von ihnen stellen wir hier vor." }),
    block("sponsor", "cta", {
      title: "Sponsor werden",
      text: "Zeig deine Marke im Livestream, auf der LED-Wand oder hier auf der Seite. Sag uns, was du dir vorstellst, dann schicken wir dir passende Möglichkeiten.",
      buttons: [{ label: "Sponsoring anfragen", url: "/werbung" }],
    }, "akzent"),
    block("partner", "logos", { title: "Unsere Partner" }),
    block("fragen", "faq", {
      title: "Häufige Fragen",
      items: [
        question("Kann ich einzelne Tage unterschiedlich buchen?", "Ja. Add-ons wählst du für jeden Veranstaltungstag einzeln."),
        question("Ist meine Anfrage schon verbindlich?", "Nein. Verbindlich wird es erst, wenn du unser Angebot bestätigst."),
        question("Ich weiß noch nicht genau, was ich brauche. Was nun?", "Nutze die Schnellanfrage. Wir melden uns und stellen das Passende mit dir zusammen."),
      ],
    }),
    block("kanaele", "social", { title: "Folge uns" }),
    block("abschluss", "cta", { title: "Bereit für deinen Stream?", buttons: [book, { label: "Schnellanfrage", url: "/buchen/schnell" }] }, "abgesetzt"),
  ];
}
