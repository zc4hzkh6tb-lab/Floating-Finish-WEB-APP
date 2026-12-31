"use client";

import { useState } from "react";
import type { AdSlot } from "@prisma/client";
import { saveSlot } from "@/app/backoffice/ad-actions";
import { ImagePicker } from "@/app/backoffice/gestaltung/ImagePicker";
import { Check, L, SaveButton } from "@/app/backoffice/ui";
import { AdImage } from "@/components/AdImage";
import { AD_MEDIA, AD_PLACES, AD_SCENES } from "@/lib/ads";

export function SlotForm({ slot, nextOrder }: { slot?: AdSlot; nextOrder: number }) {
  const [scene, setScene] = useState(slot?.scene ?? "logo");
  const [image, setImage] = useState(slot?.image ?? "");
  const [place, setPlace] = useState(slot?.place ?? "LIVESTREAM");
  const [video, setVideo] = useState(slot?.media.includes("VIDEO") ?? false);
  return (
    <form action={saveSlot} className="grid gap-4 md:grid-cols-[16rem_1fr]">
      <input type="hidden" name="id" value={slot?.id ?? ""} />
      <input type="hidden" name="image" value={image} />
      <div className="space-y-3">
        <div className="overflow-hidden rounded-lg border border-neutral-700"><AdImage slot={{ name: slot?.name ?? "Neue Werbefläche", scene, image: image || null }} /></div>
        {!image && <L label="Beispielbild"><select name="scene" value={scene} onChange={(e) => setScene(e.target.value)} className="input">{Object.entries(AD_SCENES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>}
        {image && <input type="hidden" name="scene" value={scene} />}
        <ImagePicker label="Eigenes Bild (optional)" value={image} onChange={setImage} />
      </div>
      <div className="grid content-start gap-3 sm:grid-cols-2">
        <L label="Name" className="sm:col-span-2"><input name="name" required maxLength={120} defaultValue={slot?.name} className="input" /></L>
        <L label="Beschreibung für Kunden" className="sm:col-span-2"><textarea name="text" rows={2} maxLength={1000} defaultValue={slot?.text} className="input" /></L>
        <L label="Preis ab (€ netto, leer = auf Anfrage)"><input name="priceFrom" inputMode="decimal" defaultValue={slot?.priceFrom?.toLocaleString("de-DE", { useGrouping: false }) ?? ""} className="input" /></L>
        <L label="Einheit"><input name="unit" maxLength={80} defaultValue={slot?.unit} placeholder="je Veranstaltungstag" className="input" /></L>
        <L label="Wo"><select name="place" value={place} onChange={(e) => setPlace(e.target.value)} className="input">{Object.entries(AD_PLACES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
        <L label="Höchstens Sekunden (leer = keine Vorgabe)"><input name="maxSeconds" type="number" min={1} max={3600} defaultValue={slot?.maxSeconds ?? ""} className="input" /></L>
        <fieldset className="space-y-2 sm:col-span-2">
          <legend className="mb-1 text-xs text-neutral-400">Was kann hier laufen?</legend>
          {Object.entries(AD_MEDIA).map(([k, l]) => (
            <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" name={`media_${k}`} defaultChecked={slot ? slot.media.includes(k) : k === "BILD"} onChange={k === "VIDEO" ? (e) => setVideo(e.target.checked) : undefined} className="size-4 accent-amber-500" />{l}</label>
          ))}
          {video && place === "LIVESTREAM" && <p className="text-sm text-amber-300">Achtung: YouTube erlaubt keine eingebauten Werbevideos von Firmen im Livestream.</p>}
        </fieldset>
        <div className="space-y-2"><Check name="askOften" label="Kunden fragen, wie oft es laufen soll" defaultChecked={slot?.askOften} /><Check name="active" label="Auf der Werbeseite zeigen" defaultChecked={slot?.active ?? true} /></div>
        <L label="Reihenfolge (kleine Zahl steht vorne)"><input name="sortOrder" type="number" defaultValue={slot?.sortOrder ?? nextOrder} className="input" /></L>
        <div className="sm:col-span-2"><SaveButton /></div>
      </div>
    </form>
  );
}
