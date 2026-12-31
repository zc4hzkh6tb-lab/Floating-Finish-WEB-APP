import { AD_SCENES } from "@/lib/ads";
import { imageUrl } from "@/lib/design";
import { AdScene } from "./AdScene";

/** Bild einer Werbefläche: das eigene, sonst das gezeichnete Beispiel. */
export function AdImage({ slot }: { slot: { name: string; scene: string; image: string | null } }) {
  // eslint-disable-next-line @next/next/no-img-element -- Bilder kommen fertig verkleinert aus der Datenbank
  if (slot.image) return <img src={imageUrl(slot.image)} alt={`Beispiel: ${slot.name}`} className="aspect-video w-full bg-neutral-800 object-contain" />;
  return <AdScene kind={slot.scene} label={`Beispielbild: ${AD_SCENES[slot.scene] ?? slot.name}`} />;
}
