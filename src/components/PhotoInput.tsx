"use client";

import { useState } from "react";

/** Foto aufnehmen/auswählen, im Browser verkleinern (max. 1200 px, JPEG) und als Data-URL mitschicken. */
export function PhotoInput({ name = "photo" }: { name?: string }) {
  const [data, setData] = useState("");
  const onFile = async (file?: File) => {
    if (!file) return;
    const img = await createImageBitmap(file);
    const k = Math.min(1, 1200 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    setData(c.toDataURL("image/jpeg", 0.72));
  };
  return (
    <div className="space-y-2">
      <input type="hidden" name={name} value={data} />
      <label className="btn-ghost inline-block cursor-pointer !py-1.5 text-sm">
        📷 {data ? "Anderes Foto" : "Foto aufnehmen"}
        <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
      {data && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={data} alt="Vorschau" className="max-h-48 rounded-lg" />
      )}
    </div>
  );
}
