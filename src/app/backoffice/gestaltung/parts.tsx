"use client";

import { useEffect, useRef, useState } from "react";
import { newItem, safeUrl, type Field, type Item, type Value } from "@/lib/design";
import type { Level } from "@/lib/perms";
import { ImagePicker } from "./ImagePicker";

// Gemeinsame Teile der beiden Baukästen (Kundenseiten und Dokumente).

export const uid = () => Math.random().toString(36).slice(2, 10);
export const swap = <T,>(l: T[], i: number, j: number) => { const n = [...l]; [n[i], n[j]] = [n[j], n[i]]; return n; };
export const small = "rounded px-2 py-1 text-neutral-400 hover:bg-neutral-800 hover:text-white disabled:opacity-30";

export function Labeled({ label, help, children }: { label: string; help?: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1 block text-xs text-neutral-400">{label}</span>{children}{help && <span className="mt-1 block text-[11px] text-neutral-500">{help}</span>}</label>;
}

export function Color({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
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

/** Fügt Platzhalter wie {ort} an der Schreibmarke ein. */
export function VarButtons({ vars, target, value, onChange }: { vars: Record<string, string>; target: React.RefObject<HTMLInputElement | HTMLTextAreaElement | null>; value: string; onChange: (v: string) => void }) {
  const insert = (k: string) => {
    const el = target.current;
    const at = el?.selectionStart ?? value.length;
    const token = `{${k}}`;
    onChange(value.slice(0, at) + token + value.slice(el?.selectionEnd ?? at));
    setTimeout(() => { el?.focus(); el?.setSelectionRange(at + token.length, at + token.length); });
  };
  return (
    <details className="mt-1 text-xs">
      <summary className="cursor-pointer text-neutral-400 hover:text-white">Platzhalter einfügen</summary>
      <div className="mt-1.5 flex flex-wrap gap-1">{Object.entries(vars).map(([k, l]) => <button key={k} type="button" title={l} onClick={() => insert(k)} className="rounded bg-neutral-800 px-2 py-1 text-neutral-300 hover:bg-neutral-700">{l}</button>)}</div>
    </details>
  );
}

export function FieldInput({ f, value, onChange, vars }: { f: Field; value: Value; onChange: (v: Value) => void; vars?: Record<string, string> }) {
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  if (f.type === "list") return <ListInput f={f} value={value as Item[]} onChange={onChange} />;
  const v = value as string;
  if (f.type === "image") return <ImagePicker label={f.label} value={v} onChange={onChange} />;
  const bad = f.type === "url" && !!v.trim() && !safeUrl(v);
  return (
    <div><Labeled label={f.label} help={f.help}>
      {f.type === "long" ? <textarea ref={ref} className="input" rows={4} maxLength={5000} value={v} onChange={(e) => onChange(e.target.value)} />
        : f.type === "select" ? <select className="input" value={v} onChange={(e) => onChange(e.target.value)}>{f.options!.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        : f.type === "datetime" ? <input type="datetime-local" className="input" value={v} onChange={(e) => onChange(e.target.value)} />
        : <input ref={ref} className="input" maxLength={500} value={v} onChange={(e) => onChange(e.target.value)} />}
      {bad && <span className="mt-1 block text-xs text-red-400">Diese Adresse erkenne ich nicht, der Link wird nicht angezeigt.</span>}
    </Labeled>
    {vars && (f.type === "long" || f.type === "text") && <VarButtons vars={vars} target={ref} value={v} onChange={onChange} />}</div>
  );
}

export function ListInput({ f, value, onChange }: { f: Field; value: Item[]; onChange: (v: Item[]) => void }) {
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

/** Vorschau in einem eigenen Rahmen, damit Handy und Computer so umbrechen wie in echt. */
export function PreviewFrame<T, P>({ src, design, page, onSelect, show, wide = 1200, title }: { src: string; design: T; page: P; onSelect: (id: string) => void; show: string | null; wide?: number; title: string }) {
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

  useEffect(() => { frame.current?.contentWindow?.postMessage({ type: "ff-design", design, page }, window.location.origin); }, [design, page, ready]);
  useEffect(() => { if (show) frame.current?.contentWindow?.postMessage({ type: "ff-show", id: show }, window.location.origin); }, [show]);

  const width = phone ? 390 : Math.max(wide, size.w);
  const scale = Math.min(1, size.w / width);
  return (
    <div className="flex h-[70vh] flex-col xl:h-[calc(100vh-11rem)]">
      <div className="mb-2 flex gap-1 text-sm" role="group" aria-label="Größe der Vorschau">
        {[["Computer", false], ["Handy", true]].map(([l, v]) => <button key={String(l)} type="button" aria-pressed={phone === v} onClick={() => setPhone(v as boolean)} className={`rounded-md px-3 py-1 ${phone === v ? "bg-neutral-700 text-white" : "text-neutral-400 hover:text-white"}`}>{l}</button>)}
        <span className="ml-auto self-center text-xs text-neutral-500">Baustein anklicken zum Bearbeiten</span>
      </div>
      <div ref={area} className="relative min-h-0 flex-1 overflow-hidden rounded-xl border border-neutral-700 bg-neutral-800">
        <iframe ref={frame} src={src} title={title} className="absolute top-0 left-1/2 origin-top border-0" style={{ width, height: size.h / scale, transform: `translateX(-50%) scale(${scale})` }} />
      </div>
    </div>
  );
}

type Result = { ok: true; rev: number } | { ok: false; error: string };
type Texts = { saved: string; published: string };

/** Entwurf, Veröffentlichen und Schutz vor Überschreiben: gleich für Kundenseiten und Dokumente. */
export function useDraft<T extends object>(o: { initial: T; live: T; draftRev: number; liveRev: number; level: Level; save: (d: T, rev: number) => Promise<Result>; publish: (d: T, rev: number) => Promise<Result>; texts: Texts }) {
  const [d, setD] = useState(o.initial);
  const [saved, setSaved] = useState(JSON.stringify(o.initial));
  const [liveJson, setLiveJson] = useState(JSON.stringify(o.live));
  const [revs, setRevs] = useState({ draft: o.draftRev, live: o.liveRev });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const json = JSON.stringify(d);
  // Wer nur sehen darf, kann ausprobieren, aber nichts sichern
  const readOnly = o.level === "VIEW";
  const dirty = !readOnly && json !== saved;
  const set = (x: Partial<T>) => { setMsg(null); setD((c) => ({ ...c, ...x })); };

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function save(): Promise<boolean> {
    const r = await o.save(d, revs.draft);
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
        if (!publish) setMsg({ ok: true, text: o.texts.saved });
        else {
          const r = await o.publish(d, revs.live);
          // Mit dem Recht „mit Genehmigung“ leitet der Server stattdessen mit einem Hinweis zurück
          if (r && !r.ok) setMsg({ ok: false, text: r.error });
          else if (r?.ok) {
            setLiveJson(json);
            setRevs((x) => ({ ...x, live: r.rev }));
            setMsg({ ok: true, text: o.texts.published });
          }
        }
      }
    } catch {
      setMsg({ ok: false, text: "Das hat nicht geklappt. Bitte noch einmal versuchen, deine Eingaben sind noch da." });
    }
    setBusy(false);
  }
  const load = (x: T, text: string) => { setD(x); setMsg({ ok: true, text }); };
  return { d, set, json, liveJson, readOnly, dirty, busy, msg, run, load, level: o.level };
}
type Draft<T extends object> = ReturnType<typeof useDraft<T>>;

export function EditorHead<T extends object>({ s, title, intro }: { s: Draft<T>; title: string; intro: React.ReactNode }) {
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="mt-1 text-sm text-neutral-400">{intro}</p>
        </div>
        {!s.readOnly && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-ghost" disabled={s.busy || !s.dirty} onClick={() => void s.run(false)}>Entwurf speichern</button>
            <button type="button" className="btn-primary !px-4 !py-2 text-sm" disabled={s.busy || s.json === s.liveJson} onClick={() => void s.run(true)}>{s.busy ? "Einen Moment …" : s.level === "REQUEST" ? "Zur Genehmigung geben" : "Veröffentlichen"}</button>
          </div>
        )}
      </div>
      <p role="status" className={`mt-2 min-h-5 text-sm ${s.msg ? (s.msg.ok ? "text-emerald-400" : "text-red-400") : "text-neutral-500"}`}>{s.msg?.text ?? (s.dirty ? "Es gibt ungespeicherte Änderungen." : s.json !== s.liveJson ? "Der Entwurf ist noch nicht veröffentlicht." : "")}</p>
    </>
  );
}

export function EditorTabs<K extends string>({ tabs, tab, setTab }: { tabs: readonly (readonly [K, string])[]; tab: K; setTab: (k: K) => void }) {
  return (
    <div className="mb-4 flex flex-wrap gap-1" role="tablist">
      {tabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-md px-3 py-1.5 text-sm ${tab === k ? "bg-amber-500 font-semibold text-black" : "bg-neutral-800 text-neutral-300 hover:text-white"}`}>{l}</button>)}
    </div>
  );
}

export function Versions<T extends object>({ s, before, onLoad }: { s: Draft<T>; before: T | null; onLoad: () => void }) {
  if (s.readOnly) return null;
  const load = (x: T, text: string) => { s.load(x, text); onLoad(); };
  return (
    <div className="mt-8 flex flex-wrap gap-x-4 gap-y-2 border-t border-neutral-800 pt-4 text-xs">
      {s.json !== s.liveJson && <button type="button" className="text-neutral-400 hover:text-white" onClick={() => load(JSON.parse(s.liveJson), "Veröffentlichter Stand geladen. Der Entwurf wird erst beim Speichern überschrieben.")}>Zurück zum veröffentlichten Stand</button>}
      {before && <button type="button" className="text-neutral-400 hover:text-white" onClick={() => load(before, "Vorherige Version geladen. Mit „Veröffentlichen“ gilt sie wieder.")}>Vorherige Version laden</button>}
    </div>
  );
}

export const Select = ({ label, help, value, options, onChange }: { label: string; help?: string; value: string; options: [string, string][]; onChange: (v: string) => void }) => (
  <Labeled label={label} help={help}><select className="input" value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Labeled>
);
