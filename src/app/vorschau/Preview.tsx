"use client";

import { useEffect, useState } from "react";
import BookingWizard from "@/app/buchen/BookingWizard";
import { Blocks } from "@/components/site/Blocks";
import { SiteShell } from "@/components/site/SiteShell";
import type { Design, PageKey } from "@/lib/design";
import { packageText } from "@/lib/homepageTemplate";
import type { MasterData } from "@/lib/masterdata";

const box = "rounded-xl border border-neutral-700 bg-neutral-900 p-4 shadow-sm";

function PortalSample() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 text-neutral-100">
      <header className="pt-4">
        <p className="text-sm text-neutral-500">Kundenportal</p>
        <h1 className="text-2xl font-bold">Beispiel-Veranstaltung</h1>
        <p className="text-sm">Projekt #123 · Musterstadt · Status: <b>Bestätigt</b></p>
      </header>
      <section className={box}><h2 className="font-semibold">Termine</h2><p className="mt-2 text-sm">Samstag, 09:00–18:00 Uhr</p></section>
      <section className={box}><h2 className="font-semibold">Angebote</h2><p className="mt-2 flex justify-between text-sm"><span className="text-amber-400 underline">A-100 Livestream</span><span>Versendet</span></p></section>
      <section className={box}><h2 className="font-semibold">Dateien (Logos, Grafiken, Werbevideos)</h2><p className="mt-2 text-sm text-neutral-400">Hier lädt der Kunde seine Dateien hoch.</p></section>
    </div>
  );
}

export function Preview({ data, initial }: { data: MasterData; initial: Design }) {
  const [d, setD] = useState(initial);
  const [page, setPage] = useState<PageKey>("start");

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      if (e.data?.type === "ff-design") {
        setD(e.data.design);
        setPage(e.data.page);
      } else if (e.data?.type === "ff-show") {
        document.querySelector(`[data-block="${CSS.escape(String(e.data.id))}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    };
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: "ff-ready" }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => { window.scrollTo(0, 0); }, [page]);

  // Links führen in der Vorschau nirgendwohin. Ein Klick auf einen Baustein öffnet ihn im Editor.
  const onClick = (e: React.MouseEvent) => {
    const el = e.target as HTMLElement;
    if (el.closest("a")) e.preventDefault();
    const id = el.closest<HTMLElement>("[data-block]")?.dataset.block;
    if (id) window.parent.postMessage({ type: "ff-select", id }, window.location.origin);
  };

  const blocks = <Blocks blocks={d.pages[page]} d={d} preview packages={page === "start" ? data.packages.map((p) => ({ ...p, description: packageText(p.code, p.description) })) : undefined} />;
  return (
    <div onClickCapture={onClick}>
      <SiteShell d={d} background={page === "portal" ? d.portalBackground : undefined}>
        {page === "start" && blocks}
        {page === "buchung" && <>{blocks}<div inert><BookingWizard data={data} /></div></>}
        {page === "danke" && <><div className="mx-auto max-w-xl px-4 py-20 text-center"><h1 className="text-3xl font-bold">{data.texts.danke_titel}</h1><p className="mt-4 text-neutral-400">Anfrage-Nr. 123</p><p className="mt-4 text-neutral-300">{data.texts.danke_text}</p></div>{blocks}</>}
        {page === "portal" && <>{blocks}<PortalSample /></>}
      </SiteShell>
    </div>
  );
}
