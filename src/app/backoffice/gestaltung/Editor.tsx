"use client";

import { useCallback, useState } from "react";
import { blockHint } from "@/components/site/Blocks";
import { BLOCKS, CORNERS, COVERS, FONTS, LINK_FIELDS, LOGO_SIZES, PAGES, SOCIALS, TONES, newBlock, socialUrl, type Block, type BlockType, type Design, type Field, type PageKey } from "@/lib/design";
import { HOMEPAGE_MENU, homepageBlocks } from "@/lib/homepageTemplate";
import type { Level } from "@/lib/perms";
import { publishDesign, saveDesignDraft } from "../design-actions";
import { ImagePicker } from "./ImagePicker";
import { Color, EditorHead, EditorTabs, FieldInput, Labeled, ListInput, PreviewFrame, Select, Versions, small, swap, uid, useDraft } from "./parts";

type Props = {
  initial: Design;
  live: Design;
  before: Design | null;
  draftRev: number;
  liveRev: number;
  draftInfo: string | null;
  liveInfo: string | null;
  level: Level;
  packages: { code: string; name: string }[];
  addonGroups: { name: string; addons: { code: string; name: string }[] }[];
};

const TABS = [["seiten", "Seiten"], ["aussehen", "Aussehen"], ["kopf", "Logo & Menü"], ["social", "Social & Fußzeile"], ["buchung", "Paketbilder"]] as const;
type Tab = (typeof TABS)[number][0];

const LOOKS: { name: string; accent: string; background: string; portalBackground: string }[] = [
  { name: "Wie bisher", accent: "#fe9a00", background: "#0a0a0a", portalBackground: "#f5f5f5" },
  { name: "Hell", accent: "#d97706", background: "#f5f5f4", portalBackground: "#f5f5f4" },
  { name: "Nachtblau", accent: "#38bdf8", background: "#0b1526", portalBackground: "#f1f5f9" },
  { name: "Rot und dunkel", accent: "#e11d2e", background: "#121212", portalBackground: "#f5f5f5" },
  { name: "Grün und hell", accent: "#15803d", background: "#f6f7f4", portalBackground: "#f6f7f4" },
];

function PagesTab({ d, page, setPage, open, setOpen, setBlocks, loadTemplate }: { d: Design; page: PageKey; setPage: (p: PageKey) => void; open: string | null; setOpen: (id: string | null) => void; setBlocks: (b: Block[]) => void; loadTemplate: () => void }) {
  const [adding, setAdding] = useState(false);
  const [asking, setAsking] = useState(false);
  const blocks = d.pages[page];
  const patch = (id: string, p: Partial<Block>) => setBlocks(blocks.map((b) => (b.id === id ? { ...b, ...p } : b)));
  return (
    <div className="space-y-3">
      <Labeled label="Seite" help={PAGES[page].help}>
        <select className="input" value={page} onChange={(e) => { setPage(e.target.value as PageKey); setOpen(null); }}>{(Object.keys(PAGES) as PageKey[]).map((k) => <option key={k} value={k}>{PAGES[k].label}</option>)}</select>
      </Labeled>
      {page === "start" && (asking ? (
        <div className="space-y-3 rounded-lg border border-amber-500 p-3 text-sm">
          <p>Die Vorlage ersetzt die Bausteine der Startseite und das Menü oben in deinem Entwurf. Kunden sehen das erst nach dem Veröffentlichen.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary !px-3 !py-1.5" onClick={() => { loadTemplate(); setOpen(null); setAsking(false); }}>Vorlage laden</button>
            <button type="button" className="btn-ghost !px-3 !py-1.5" onClick={() => setAsking(false)}>Abbrechen</button>
          </div>
        </div>
      ) : <button type="button" className="btn-ghost w-full" onClick={() => setAsking(true)}>Homepage-Vorlage laden</button>)}
      {!blocks.length && <p className="rounded-lg border border-dashed border-neutral-700 p-4 text-sm text-neutral-400">Hier steht noch kein Baustein.</p>}
      {blocks.map((b, i) => {
        const def = BLOCKS[b.type];
        const isOpen = open === b.id;
        const title = typeof b.data.title === "string" ? b.data.title : "";
        const hint = blockHint(b, d);
        return (
          <div key={b.id} id={`baustein-${b.id}`} className={`rounded-xl border ${isOpen ? "border-amber-500" : "border-neutral-700"}`}>
            <div className="flex items-center gap-1 p-2">
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : b.id)} className={`min-w-0 flex-1 px-1 text-left ${b.hidden ? "opacity-50" : ""}`}>
                <span className="block text-sm font-semibold">{def.label}{b.hidden && " (ausgeblendet)"}</span>
                <span className="block truncate text-xs text-neutral-400">{hint ? <span className="text-amber-300">{hint}</span> : title || def.help}</span>
              </button>
              <button type="button" className={small} disabled={i === 0} onClick={() => setBlocks(swap(blocks, i, i - 1))} aria-label={`${def.label} nach oben`}>↑</button>
              <button type="button" className={small} disabled={i === blocks.length - 1} onClick={() => setBlocks(swap(blocks, i, i + 1))} aria-label={`${def.label} nach unten`}>↓</button>
            </div>
            {isOpen && (
              <div className="space-y-4 border-t border-neutral-800 p-3">
                {(def.fields as Field[]).map((f) => <FieldInput key={f.key} f={f} value={b.data[f.key]} onChange={(v) => patch(b.id, { data: { ...b.data, [f.key]: v } })} />)}
                {b.type !== "hero" && <Labeled label="Hintergrund"><select className="input" value={b.tone} onChange={(e) => patch(b.id, { tone: e.target.value })}>{TONES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Labeled>}
                {page === "start" && <p className="text-xs text-neutral-500">Als Ziel im Menü: <code className="text-neutral-300">/#{b.id}</code></p>}
                <div className="flex flex-wrap gap-2 border-t border-neutral-800 pt-3">
                  <button type="button" className="btn-ghost !px-3 !py-1.5" onClick={() => patch(b.id, { hidden: !b.hidden })}>{b.hidden ? "Einblenden" : "Ausblenden"}</button>
                  <button type="button" className="btn-ghost !px-3 !py-1.5" onClick={() => { const c = { ...structuredClone(b), id: uid() }; setBlocks([...blocks.slice(0, i + 1), c, ...blocks.slice(i + 1)]); setOpen(c.id); }}>Verdoppeln</button>
                  <button type="button" className="btn-ghost !border-red-900 !px-3 !py-1.5 text-red-400" onClick={() => { setBlocks(blocks.filter((x) => x.id !== b.id)); setOpen(null); }}>Entfernen</button>
                </div>
              </div>
            )}
          </div>
        );
      })}
      {adding ? (
        <div className="rounded-xl border border-neutral-700 p-2">
          {(Object.keys(BLOCKS) as BlockType[]).filter((t) => !("only" in BLOCKS[t]) || (BLOCKS[t] as { only: PageKey[] }).only.includes(page)).map((t) => (
            <button key={t} type="button" className="block w-full rounded-lg px-3 py-2 text-left hover:bg-neutral-800" onClick={() => { const b = newBlock(t, uid()); setBlocks([...blocks, b]); setOpen(b.id); setAdding(false); }}>
              <span className="block text-sm font-semibold">{BLOCKS[t].label}</span>
              <span className="block text-xs text-neutral-400">{BLOCKS[t].help}</span>
            </button>
          ))}
          <button type="button" className="px-3 py-2 text-sm text-neutral-400 hover:text-white" onClick={() => setAdding(false)}>Abbrechen</button>
        </div>
      ) : (
        <button type="button" className="btn-ghost w-full" onClick={() => setAdding(true)}>+ Baustein hinzufügen</button>
      )}
    </div>
  );
}

export function Editor(p: Props) {
  const s = useDraft({
    ...p, save: saveDesignDraft, publish: publishDesign,
    texts: { saved: "Entwurf gespeichert. Kunden sehen ihn erst nach dem Veröffentlichen.", published: "Veröffentlicht. Kunden sehen jetzt diese Gestaltung." },
  });
  const { d, set } = s;
  const [tab, setTab] = useState<Tab>("seiten");
  const [page, setPageState] = useState<PageKey>("start");
  const [open, setOpen] = useState<string | null>(null);

  const select = useCallback((id: string) => {
    setTab("seiten");
    setOpen(id);
    setTimeout(() => document.getElementById(`baustein-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
  }, []);

  const select2 = (label: string, value: string, options: [string, string][], onChange: (v: string) => void) => <Select label={label} value={value} options={options} onChange={onChange} />;
  const imageRow = (kind: "packageImages" | "addonImages", x: { code: string; name: string }) => (
    <ImagePicker key={x.code} label={x.name} value={d[kind][x.code] ?? ""} onChange={(id) => { const n = { ...d[kind] }; if (id) n[x.code] = id; else delete n[x.code]; set({ [kind]: n }); }} />
  );

  return (
    <div className="px-4 py-6">
      <EditorHead
        s={s}
        title="Gestaltung der Kundenseiten"
        intro={<>Startseite, Buchung, Danke-Seite, Kundenportal und der Rahmen um das Online-Angebot. {p.liveInfo ? `Zuletzt veröffentlicht: ${p.liveInfo}.` : "Noch nichts veröffentlicht, Kunden sehen das bisherige Aussehen."}{p.draftInfo && ` Entwurf: ${p.draftInfo}.`}</>}
      />

      <div className="mt-3 grid gap-6 xl:grid-cols-[400px_minmax(0,1fr)]">
        <div className="min-w-0 xl:max-h-[calc(100vh-11rem)] xl:overflow-y-auto xl:pr-2">
          <EditorTabs tabs={TABS} tab={tab} setTab={setTab} />

          {tab === "seiten" && <PagesTab d={d} page={page} setPage={setPageState} open={open} setOpen={setOpen} setBlocks={(b) => set({ pages: { ...d.pages, [page]: b } })} loadTemplate={() => set({ menu: HOMEPAGE_MENU, pages: { ...d.pages, start: homepageBlocks(d.pages.start) } })} />}

          {tab === "aussehen" && (
            <div className="space-y-5">
              <div>
                <span className="mb-1 block text-xs text-neutral-400">Farbvorlagen</span>
                <div className="flex flex-wrap gap-2">
                  {LOOKS.map(({ name, ...c }) => <button key={name} type="button" onClick={() => set(c)} className="flex items-center gap-2 rounded-lg border border-neutral-700 px-3 py-2 text-sm hover:border-neutral-500"><span className="flex size-5 items-center justify-center rounded-full border border-neutral-500" style={{ background: c.background }}><span className="size-2.5 rounded-full" style={{ background: c.accent }} /></span>{name}</button>)}
                </div>
              </div>
              <Color label="Akzentfarbe (Knöpfe, Links, Markierungen)" value={d.accent} onChange={(accent) => set({ accent })} />
              <Color label="Hintergrundfarbe" value={d.background} onChange={(background) => set({ background })} />
              <Color label="Hintergrundfarbe im Kundenportal und um das Angebot" value={d.portalBackground} onChange={(portalBackground) => set({ portalBackground })} />
              <p className="text-xs text-neutral-500">Schriftfarben passen sich automatisch an, damit alles lesbar bleibt.</p>
              <ImagePicker label="Hintergrundbild für alle Kundenseiten" value={d.backgroundImage} onChange={(backgroundImage) => set({ backgroundImage })} />
              {d.backgroundImage && select2("Wie stark soll das Hintergrundbild zu sehen sein?", d.backgroundCover, COVERS, (backgroundCover) => set({ backgroundCover }))}
              {select2("Schrift", d.font, Object.entries(FONTS).map(([k, f]) => [k, f.label]), (v) => set({ font: v as Design["font"] }))}
              {select2("Ecken", d.corners, Object.entries(CORNERS), (v) => set({ corners: v as Design["corners"] }))}
            </div>
          )}

          {tab === "kopf" && (
            <div className="space-y-5">
              <ImagePicker label="Logo (am besten mit durchsichtigem Hintergrund)" value={d.logo} onChange={(logo) => set({ logo })} />
              {d.logo && select2("Größe des Logos", d.logoSize, Object.entries(LOGO_SIZES), (v) => set({ logoSize: v as Design["logoSize"] }))}
              <Labeled label={d.logo ? "Name (für Vorleseprogramme)" : "Schriftzug, solange kein Logo gewählt ist"} help="Leer = FloatingFinish"><input className="input" maxLength={60} value={d.logoText} onChange={(e) => set({ logoText: e.target.value })} /></Labeled>
              <ListInput f={{ key: "menu", label: "Menü oben", type: "list", itemLabel: "Menüpunkt", max: 6, fields: LINK_FIELDS }} value={d.menu} onChange={(menu) => set({ menu })} />
            </div>
          )}

          {tab === "social" && (
            <div className="space-y-4">
              {SOCIALS.map((s) => {
                const v = d.social[s.key] ?? "";
                const url = socialUrl(s.key, v);
                return (
                  <Labeled key={s.key} label={s.label}>
                    <input className="input" maxLength={300} placeholder={s.example} value={v} onChange={(e) => { const n = { ...d.social }; if (e.target.value) n[s.key] = e.target.value; else delete n[s.key]; set({ social: n }); }} />
                    {v && <span className={`mt-1 block truncate text-xs ${url ? "text-neutral-500" : "text-red-400"}`}>{url || "Das erkenne ich nicht, bitte den ganzen Link einfügen."}</span>}
                  </Labeled>
                );
              })}
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-amber-500" checked={d.socialInHeader} onChange={(e) => set({ socialInHeader: e.target.checked })} />Symbole auch oben neben dem Menü zeigen</label>
              <Labeled label="Text in der Fußzeile"><textarea className="input" rows={3} maxLength={1000} value={d.footerText} onChange={(e) => set({ footerText: e.target.value })} /></Labeled>
              <ListInput f={{ key: "footerLinks", label: "Links in der Fußzeile", type: "list", itemLabel: "Link", max: 10, fields: LINK_FIELDS }} value={d.footerLinks} onChange={(footerLinks) => set({ footerLinks })} />
              <p className="text-xs text-neutral-500">Links ohne Ziel werden nicht angezeigt. Impressum und Datenschutz sollten vor dem öffentlichen Start eingetragen sein.</p>
            </div>
          )}

          {tab === "buchung" && (
            <div className="space-y-5">
              <p className="text-sm text-neutral-400">Bilder zu Paketen und Add-ons in der Buchung. Sie sind erst in den Schritten „Grundsetup“, „Kameras“ und „Add-ons“ zu sehen, nicht in der Vorschau rechts.</p>
              <h2 className="font-semibold">Pakete</h2>
              {p.packages.map((x) => imageRow("packageImages", x))}
              {p.addonGroups.map((g) => <div key={g.name} className="space-y-4"><h2 className="font-semibold">{g.name}</h2>{g.addons.map((x) => imageRow("addonImages", x))}</div>)}
            </div>
          )}

          <Versions s={s} before={p.before} onLoad={() => setOpen(null)} />
        </div>
        <PreviewFrame src="/vorschau" title="Vorschau der Kundenseite" design={d} page={page} onSelect={select} show={open} />
      </div>
    </div>
  );
}
