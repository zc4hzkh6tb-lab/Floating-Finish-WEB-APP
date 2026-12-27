"use client";

import { useState } from "react";
import { imageUrl } from "@/lib/design";

/** YouTube erst nach einem Klick laden, vorher gehen keine Daten an YouTube. */
export function Video({ id, image, title }: { id: string; image: string; title: string }) {
  const [on, setOn] = useState(false);
  if (on) return <iframe src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`} title={title || "Video"} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen className="aspect-video w-full rounded-xl" />;
  return (
    <button type="button" onClick={() => setOn(true)} className="group relative flex aspect-video w-full flex-col items-center justify-center gap-3 overflow-hidden rounded-xl border border-neutral-700 bg-neutral-900">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {image && <img src={imageUrl(image)} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      <span className="relative flex size-16 items-center justify-center rounded-full transition group-hover:scale-105" style={{ background: "var(--ff-accent)", color: "var(--ff-on-accent)" }}><svg viewBox="0 0 24 24" className="ml-1 size-7" fill="currentColor" aria-hidden><path d="M6 4v16l14-8z" /></svg></span>
      <span className="relative rounded-lg px-3 py-1.5 text-sm" style={{ background: "rgb(0 0 0 / .7)", color: "#fff" }}>Video abspielen (lädt Inhalte von YouTube)</span>
    </button>
  );
}
