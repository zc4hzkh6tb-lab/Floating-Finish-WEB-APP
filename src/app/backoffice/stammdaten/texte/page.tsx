import { requireArea } from "@/lib/gate";
import { BOOKING_TEXTS, type BookingTextDef, type BookingTextKey } from "@/lib/bookingTexts";
import { loadBookingTexts } from "@/lib/bookingTextsDb";
import { saveBookingTexts } from "../../actions";
import { Fold, L, Page, SaveButton } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Buchungstexte" };

export default async function TextePage() {
  await requireArea("buchungstool");
  const texts = await loadBookingTexts();
  const defs = Object.entries(BOOKING_TEXTS) as [BookingTextKey, BookingTextDef][];
  // Die Startseite besteht aus Bausteinen und wird unter „Gestaltung“ bearbeitet
  const groups = [...new Set(defs.map(([, t]) => t.group))].filter((g) => g !== "Startseite");
  const link = (href: string, label: string) => <a href={href} className="text-amber-400 hover:underline">{label}</a>;
  return (
    <Page
      title="Buchungstexte"
      intro={
        <>
          Alle Texte, die der Kunde auf der Buchungsseite liest. Wörter in geschweiften Klammern wie {"{anzahl}"} füllt das System selbst aus. Ein geleertes Feld blendet den Text aus oder stellt den Standardtext wieder her, das steht jeweils darunter. Startseite, Bilder und Farben findest du unter {link("/backoffice/gestaltung", "Gestaltung")}. Texte zu Paketen, Add-ons, Strom und Ballast stehen direkt dort: {link("/backoffice/stammdaten/pakete", "Pakete")}, {link("/backoffice/stammdaten/addons", "Add-ons")}, {link("/backoffice/daten/led-bespielung", "LED-Bespielung")}, {link("/backoffice/stammdaten/led-groessen", "LED-Größen")}.
        </>
      }
    >
      {groups.map((g) => (
        <Fold key={g} title={g}>
          <form action={saveBookingTexts} className="grid gap-3 sm:grid-cols-2">
            {defs.filter(([, t]) => t.group === g).map(([k, t]) => (
              <L key={k} label={t.label} className={t.long ? "sm:col-span-2" : ""}>
                {t.long ? <textarea key={texts[k]} name={k} defaultValue={texts[k]} rows={3} className="input" /> : <input key={texts[k]} name={k} defaultValue={texts[k]} className="input" />}
                <span className="mt-1 block text-[11px] text-neutral-500">
                  {t.optional ? "Leer = ausgeblendet." : "Leer = Standardtext."}
                  {texts[k] !== t.def && t.def && ` Standard: ${t.def}`}
                </span>
              </L>
            ))}
            <div className="sm:col-span-2"><SaveButton /></div>
          </form>
        </Fold>
      ))}
    </Page>
  );
}
