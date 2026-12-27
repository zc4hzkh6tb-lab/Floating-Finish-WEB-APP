"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { emptyReason } from "@/components/site/Blocks";
import { BLOCKS, CORNERS, COVERS, FONTS, LINK_FIELDS, LOGO_SIZES, PAGES, SOCIALS, TONES, newBlock, newItem, safeUrl, socialUrl, type Block, type BlockType, type Design, type Field, type Item, type PageKey, type Value } from "@/lib/design";
import type { Level } from "@/lib/perms";
import { publishDesign, saveDesignDraft } from "../design-actions";
import { ImagePicker } from "./ImagePicker";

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

const uid = () => Math.random().toString(36).slice(2, 10);
const swap = <T,>(l: T[], i: number, j: number) => { const n = [...l]; [n[i], n[j]] = [n[j], n[i]]; return n; };
const small = "rounded px-2 py-1 text-neutral-400 hover:bg-neutral-800 hover:text-white disabled:opacity-30";

const LOOKS: { name: string; accent: string; background: string; portalBackground: string }[] = [
  { name: "Wie bisher", accent: "#fe9a00", background: "#0a0a0a", portalBackground: "#f5f5f5" },
  { name: "Hell", accent: "#d97706", background: "#f5f5f4", portalBackground: "#f5f5f4" },
  { name: "Nachtblau", accent: "#38bdf8", background: "#0b1526", portalBackground: "#f1f5f9" },
  { name: "Rot und dunkel", accent: "#e11d2e", background: "#121212", portalBackground: "#f5f5f5" },
  { name: "Grün und hell", accent: "#15803d", background: "#f6f7f4", portalBackground: "#f6f7f4" },
];

function Labeled({ label, help, children }: { label: string; help?: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1 block text-xs text-neutral-400">{label}</span>{children}{help && <span className="mt-1 block text-[11px] text-neutral-500">{help}</span>}</label>;
}

function Color({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <div>
      <span className="mb-1 block text-xs text-neutral-400">{label}</span>
      <div className="flex gap-2">
        <input type="color" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="h-10 w-14 cursor-pointer rounded border border-neutral-700 bg-neutral-900" />
        <input className="input !w-32 font-mono" aria-label={`${label} als Farbwert`} value={text} onChange={(e) => { setText(e.target.value); if (/^#[0-9a-f]{6}$/i.test(e.target.value)) onChange(e.target.value.toLowerCase()); }} onBlur={() => setText(value)} />
      </div>
    </div>
  );
}

function FieldInput({ f, value, onChange }: { f: Field; value: Value; onChange: (v: Value) => void }) {
  if (f.type === "list") return <ListInput f={f} value={value as Item[]} onChange={onChange} />;
  const v = value as string;
  if (f.type === "image") return <ImagePicker label={f.label} value={v} onChange={onChange} />;
  const bad = f.type === "url" && !!v.trim() && !safeUrl(v);
  return (
    <Labeled label={f.label} help={f.help}>
      {f.type === "long" ? <textarea className="input" rows={4} maxLength={5000} value={v} onChange={(e) => onChange(e.target.value)} />
        : f.type === "select" ? <select className="input" value={v} onChange={(e) => onChange(e.target.value)}>{f.options!.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        : <input className="input" maxLength={500} value={v} onChange={(e) => onChange(e.target.value)} />}
      {bad && <span className="mt-1 block text-xs text-red-400">Diese Adresse erkenne ich nicht, der Link wird nicht angezeigt.</span>}
    </Labeled>
  );
}

function ListInput({ f, value, onChange }: { f: Field; value: Item[]; onChange: (v: Item[]) => void }) {
  const name = f.itemLabel ?? "Eintrag";
  return (
    <div>
      <span className="mb-1 block text-xs text-neutral-400">{f.label}</span>
      <div className="space-y-2">
        {value.map((item, i) => (
          <div key={i} className="space-y-3 rounded-lg border border-neutral-800 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-neutral-400">{name} {i + 1}</span>
              <span>
                <button type="button" className={small} disabled={i === 0} onClick={() => onChange(swap(value, i, i - 1))} aria-label={`${name} ${i + 1} nach oben`}>↑</button>
                <button type="button" className={small} disabled={i === value.length - 1} onClick={() => onChange(swap(value, i, i + 1))} aria-label={`${name} ${i + 1} nach unten`}>↓</button>
                <button type="button" className={`${small} !text-red-400`} onClick={() => onChange(value.filter((_, n) => n !== i))} aria-label={`${name} ${i + 1} entfernen`}>✕</button>
              </span>
            </div>
            {f.fields!.map((x) => <FieldInput key={x.key} f={x} value={item[x.key] ?? ""} onChange={(v) => onChange(value.map((o, n) => (n === i ? { ...o, [x.key]: v as string } : o)))} />)}
          </div>
        ))}
      </div>
      {value.length < (f.max ?? 20) && <button type="button" className="btn-ghost mt-2 !px-3 !py-1.5" onClick={() => onChange([...value, newItem(f.fields!)])}>+ {name}</button>}
    </div>
  );
}

function PagesTab({ d, page, setPage, open, setOpen, setBlocks }: { d: Design; page: PageKey; setPage: (p: PageKey) => void; open: string | null; setOpen: (id: string | null) => void; setBlocks: (b: Block[]) => void }) {
  const [adding, setAdding] = useState(false);
  const blocks = d.pages[page];
  const patch = (id: string, p: Partial<Block>) => setBlocks(blocks.map((b) => (b.id === id ? { ...b, ...p } : b)));
  return (
    <div className="space-y-3">
      <Labeled label="Seite" help={PAGES[page].help}>
        <select className="input" value={page} onChange={(e) => { setPage(e.target.value as PageKey); setOpen(null); }}>{(Object.keys(PAGES) as PageKey[]).map((k) => <option key={k} value={k}>{PAGES[k].label}</option>)}</select>
      </Labeled>
      {!blocks.length && <p className="rounded-lg border border-dashed border-neutral-700 p-4 text-sm text-neutral-400">Hier steht noch kein Baustein.</p>}
      {blocks.map((b, i) => {
        const def = BLOCKS[b.type];
        const isOpen = open === b.id;
        const title = typeof b.data.title === "string" ? b.data.title : "";
        const hint = emptyReason(b, d);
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
          {(Object.keys(BLOCKS) as BlockType[]).map((t) => (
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

/** Vorschau in einem eigenen Rahmen, damit Handy und Computer so umbrechen wie in echt. */
function PreviewFrame({ d, page, onSelect, show }: { d: Design; page: PageKey; onSelect: (id: string) => void; show: string | null }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const [phone, setPhone] = useState(false);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [ready, setReady] = useState(0);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      if (e.data?.type === "ff-ready") setReady((n) => n + 1);
      if (e.data?.type === "ff-select") onSelect(String(e.data.id));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [onSelect]);

  useEffect(() => {
    const o = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    o.observe(area.current!);
    return () => o.disconnect();
  }, []);

  useEffect(() => { frame.current?.contentWindow?.postMessage({ type: "ff-design", design: d, page }, window.location.origin); }, [d, page, ready]);
  useEffect(() => { if (show) frame.current?.contentWindow?.postMessage({ type: "ff-show", id: show }, window.location.origin); }, [show]);

  const width = phone ? 390 : Math.max(1200, size.w);
  const scale = Math.min(1, size.w / width);
  return (
    <div className="flex h-[70vh] flex-col xl:h-[calc(100vh-11rem)]">
      <div className="mb-2 flex gap-1 text-sm" role="group" aria-label="Größe der Vorschau">
        {[["Computer", false], ["Handy", true]].map(([l, v]) => <button key={String(l)} type="button" aria-pressed={phone === v} onClick={() => setPhone(v as boolean)} className={`rounded-md px-3 py-1 ${phone === v ? "bg-neutral-700 text-white" : "text-neutral-400 hover:text-white"}`}>{l}</button>)}
        <span className="ml-auto self-center text-xs text-neutral-500">Baustein anklicken zum Bearbeiten</span>
      </div>
      <div ref={area} className="relative min-h-0 flex-1 overflow-hidden rounded-xl border border-neutral-700 bg-neutral-800">
        <iframe ref={frame} src="/vorschau" title="Vorschau der Kundenseite" className="absolute top-0 left-1/2 origin-top border-0" style={{ width, height: size.h / scale, transform: `translateX(-50%) scale(${scale})` }} />
      </div>
    </div>
  );
}

export function Editor(p: Props) {
  const [d, setD] = useState(p.initial);
  const [saved, setSaved] = useState(JSON.stringify(p.initial));
  const [liveJson, setLiveJson] = useState(JSON.stringify(p.live));
  const [revs, setRevs] = useState({ draft: p.draftRev, live: p.liveRev });
  const [tab, setTab] = useState<Tab>("seiten");
  const [page, setPageState] = useState<PageKey>("start");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const json = JSON.stringify(d);
  // Wer nur sehen darf, kann ausprobieren, aber nichts sichern
  const readOnly = p.level === "VIEW";
  const dirty = !readOnly && json !== saved;
  const set = (x: Partial<Design>) => { setMsg(null); setD((o) => ({ ...o, ...x })); };

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const select = useCallback((id: string) => {
    setTab("seiten");
    setOpen(id);
    setTimeout(() => document.getElementById(`baustein-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
  }, []);

  async function save(): Promise<boolean> {
    const r = await saveDesignDraft(d, revs.draft);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return false; }
    setSaved(json);
    setRevs((x) => ({ ...x, draft: r.rev }));
    return true;
  }
  async function run(publish: boolean) {
    setBusy(true);
    setMsg(null);
    try {
      if ((!dirty && publish) || (await save())) {
        if (!publish) setMsg({ ok: true, text: "Entwurf gespeichert. Kunden sehen ihn erst nach dem Veröffentlichen." });
        else {
          const r = await publishDesign(d, revs.live);
          // Mit dem Recht „mit Genehmigung“ leitet der Server stattdessen mit einem Hinweis zurück
          if (r && !r.ok) setMsg({ ok: false, text: r.error });
          else if (r?.ok) {
            setLiveJson(json);
            setRevs((x) => ({ ...x, live: r.rev }));
            setMsg({ ok: true, text: "Veröffentlicht. Kunden sehen jetzt diese Gestaltung." });
          }
        }
      }
    } catch {
      setMsg({ ok: false, text: "Das hat nicht geklappt. Bitte noch einmal versuchen, deine Eingaben sind noch da." });
    }
    setBusy(false);
  }
  const load = (x: Design, text: string) => { setD(x); setOpen(null); setMsg({ ok: true, text }); };

  const select2 = (label: string, value: string, options: [string, string][], onChange: (v: string) => void) => <Labeled label={label}><select className="input" value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Labeled>;
  const imageRow = (kind: "packageImages" | "addonImages", x: { code: string; name: string }) => (
    <ImagePicker key={x.code} label={x.name} value={d[kind][x.code] ?? ""} onChange={(id) => { const n = { ...d[kind] }; if (id) n[x.code] = id; else delete n[x.code]; set({ [kind]: n }); }} />
  );

  return (
    <div className="px-4 py-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Gestaltung der Kundenseiten</h1>
          <p className="mt-1 text-sm text-neutral-400">
            Startseite, Buchung, Danke-Seite, Kundenportal und der Rahmen um das Online-Angebot. {p.liveInfo ? `Zuletzt veröffentlicht: ${p.liveInfo}.` : "Noch nichts veröffentlicht, Kunden sehen das bisherige Aussehen."}{p.draftInfo && ` Entwurf: ${p.draftInfo}.`}
          </p>
        </div>
        {!readOnly && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-ghost" disabled={busy || !dirty} onClick={() => void run(false)}>Entwurf speichern</button>
            <button type="button" className="btn-primary !px-4 !py-2 text-sm" disabled={busy || json === liveJson} onClick={() => void run(true)}>{busy ? "Einen Moment …" : p.level === "REQUEST" ? "Zur Genehmigung geben" : "Veröffentlichen"}</button>
          </div>
        )}
      </div>
      <p role="status" className={`mt-2 min-h-5 text-sm ${msg ? (msg.ok ? "text-emerald-400" : "text-red-400") : "text-neutral-500"}`}>{msg?.text ?? (dirty ? "Es gibt ungespeicherte Änderungen." : json !== liveJson ? "Der Entwurf ist noch nicht veröffentlicht." : "")}</p>

      <div className="mt-3 grid gap-6 xl:grid-cols-[400px_minmax(0,1fr)]">
        <div className="min-w-0 xl:max-h-[calc(100vh-11rem)] xl:overflow-y-auto xl:pr-2">
          <div className="mb-4 flex flex-wrap gap-1" role="tablist">
            {TABS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-md px-3 py-1.5 text-sm ${tab === k ? "bg-amber-500 font-semibold text-black" : "bg-neutral-800 text-neutral-300 hover:text-white"}`}>{l}</button>)}
          </div>

          {tab === "seiten" && <PagesTab d={d} page={page} setPage={setPageState} open={open} setOpen={setOpen} setBlocks={(b) => set({ pages: { ...d.pages, [page]: b } })} />}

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

          {!readOnly && (
            <div className="mt-8 flex flex-wrap gap-x-4 gap-y-2 border-t border-neutral-800 pt-4 text-xs">
              {json !== liveJson && <button type="button" className="text-neutral-400 hover:text-white" onClick={() => load(JSON.parse(liveJson), "Veröffentlichter Stand geladen. Der Entwurf wird erst beim Speichern überschrieben.")}>Zurück zum veröffentlichten Stand</button>}
              {p.before && <button type="button" className="text-neutral-400 hover:text-white" onClick={() => load(p.before!, "Vorherige Version geladen. Mit „Veröffentlichen“ sehen Kunden sie wieder.")}>Vorherige Version laden</button>}
            </div>
          )}
        </div>
        <PreviewFrame d={d} page={page} onSelect={select} show={open} />
      </div>
    </div>
  );
}
