import { deleteSlot } from "@/app/backoffice/ad-actions";
import { ImageLibrary } from "@/app/backoffice/gestaltung/ImagePicker";
import { DeleteButton, Fold } from "@/app/backoffice/ui";
import { AD_PLACES, adPriceLine } from "@/lib/ads";
import { prisma } from "@/lib/db";
import { requireArea } from "@/lib/gate";
import { ToolPage, type Search } from "../ui";
import { SlotForm } from "./SlotForm";

export default async function SlotsPage({ searchParams }: { searchParams: Search }) {
  const { level } = await requireArea("werbung");
  const [slots, images, params] = await Promise.all([
    prisma.adSlot.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.siteImage.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, name: true, width: true, height: true, size: true } }),
    searchParams,
  ]);
  const nextOrder = Math.max(0, ...slots.map((s) => s.sortOrder)) + 10;
  return (
    <ToolPage title="Werbeflächen" intro="Das können Kunden auf der Werbeseite auswählen. Ohne Preis steht dort „Preis auf Anfrage“." params={params}>
      <ImageLibrary initial={images} canUpload={level !== "VIEW"} canDelete={level === "EDIT"}>
        <div className="space-y-3">
          {slots.map((s) => (
            <Fold key={`${s.id}-${JSON.stringify(s)}`} title={s.name} muted={!s.active} meta={[AD_PLACES[s.place], adPriceLine(s), !s.active && "ausgeblendet"].filter(Boolean).join(" · ")}>
              <SlotForm slot={s} nextOrder={nextOrder} />
              <div className="mt-4 border-t border-neutral-800 pt-4"><Fold title="Werbefläche löschen"><p className="mb-3 text-sm text-neutral-400">Bereits eingegangene Anfragen bleiben erhalten. Zum Ausblenden reicht es, den Haken „Auf der Werbeseite zeigen“ zu entfernen.</p><DeleteButton action={deleteSlot} id={s.id} label="Endgültig löschen" /></Fold></div>
            </Fold>
          ))}
          {level !== "VIEW" && <Fold key={`neu-${slots.length}`} isNew title="Neue Werbefläche"><SlotForm nextOrder={nextOrder} /></Fold>}
        </div>
      </ImageLibrary>
    </ToolPage>
  );
}
