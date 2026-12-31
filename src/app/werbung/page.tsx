import { loadActiveSlots, loadAdEvents, loadAdSettings } from "@/lib/adsDb";
import { mayPreviewAds } from "@/lib/adsAccess";
import { AdForm } from "./AdForm";

export const metadata = { title: "Werbung buchen" };

export default async function WerbungPage() {
  const s = await loadAdSettings();
  if (!s.werbung_online && !(await mayPreviewAds())) return null; // den Hinweis zeigt das Layout
  const [slots, events] = await Promise.all([loadActiveSlots(), loadAdEvents()]);
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8">
      <AdForm title={s.werbung_titel} intro={s.werbung_text} events={events} slots={slots.map(({ id, name, text, place, scene, image, unit, priceFrom, media, maxSeconds, askOften }) => ({ id, name, text, place, scene, image, unit, priceFrom, media, maxSeconds, askOften }))} />
    </div>
  );
}
