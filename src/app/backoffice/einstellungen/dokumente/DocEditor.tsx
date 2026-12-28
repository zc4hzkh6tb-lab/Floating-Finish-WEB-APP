"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { FONTS, LOGO_SIZES, type Item } from "@/lib/design";
import { BASE_VARS, DOCS, DOC_BLOCKS, DOC_KEYS, FOLLOW, FOOTERS, HEAD_COLORS, PAPER_LIMITS, TABLES, TEXT_SIZES, blockFields, docVars, newDocBlock, newPaper, type DocBlock, type DocBlockType, type DocConfig, type DocDesign, type DocKey, type Paper } from "@/lib/docDesign";
import { FOLDER_PARTS, MAX_SUMMARY, type FolderConfig, type PartConfig } from "@/lib/folder";
import type { Level } from "@/lib/perms";
import { publishDocs, saveDocsDraft } from "../../docs-actions";
import { ImagePicker } from "../../gestaltung/ImagePicker";
import { Color, EditorHead, EditorTabs, FieldInput, Labeled, PreviewFrame, Select, VarButtons, Versions, small, swap, uid, useDraft } from "../../gestaltung/parts";

type Props = { initial: DocDesign; live: DocDesign; before: DocDesign | null; base: DocDesign; draftRev: number; liveRev: number; draftInfo: string | null; liveInfo: string | null; level: Level; siteAccent: string };

const TABS = [["dokumente", "Dokumente"], ["aussehen", "Aussehen"], ["papier", "Logo & Briefpapier"], ["fuss", "Fußzeile"]] as const;
type Tab = (typeof TABS)[number][0];
const FREE = (Object.keys(DOC_BLOCKS) as DocBlockType[]).filter((t) => !DOC_BLOCKS[t].core);
const COMPANY = { firma: BASE_VARS.firma, adresse: BASE_VARS.adresse, kontakt: BASE_VARS.kontakt, bank: BASE_VARS.bank };
const opts = (o: Record<string, string>) => Object.entries(o) as [string, string][];
const str = (b: DocBlock, k: string) => (typeof b.data[k] === "string" ? (b.data[k] as string) : "");

/** Warum ein Baustein gerade nicht zu sehen ist. */
function emptyReason(b: DocBlock) {
  if (b.type === "bild" && !str(b, "image") && str(b, "fallback") !== "start") return "Noch kein Bild gewählt";
  if (b.type === "text" && !str(b, "title").trim() && !str(b, "text").trim()) return "Noch kein Text";
  if (b.type === "spalten" && !str(b, "left").trim() && !str(b, "right").trim()) return "Noch kein Text";
  if (b.type === "logos" && !(b.data.items as Item[]).some((i) => i.image)) return "Noch kein Logo gewählt";
  return "";
}

function VarText({ label, help, value, onChange, vars, rows = 3, max = 5000 }: { label: string; help?: string; value: string; onChange: (v: string) => void; vars: Record<string, string>; rows?: number; max?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  return (
    <div>
      <Labeled label={label} help={help}><textarea ref={ref} className="input" rows={rows} maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} /></Labeled>
      <VarButtons vars={vars} target={ref} value={value} onChange={onChange} />
    </div>
  );
}

/** Teile der Auftraggebermappe und die verbindliche Bestätigung. */
function FolderContent({ m, set }: { m: FolderConfig; set: (m: Partial<FolderConfig>) => void }) {
  const [open, setOpen] = useState("");
  const vars = { ...BASE_VARS, einleitung: "Einleitung aus dem Angebot", schluss: "Schlusstext aus dem Angebot", angebot: "Angebotsnummer" };
  const patch = (i: number, p: Partial<PartConfig>) => set({ parts: m.parts.map((x, n) => (n === i ? { ...x, ...p } : x)) });
  return (
    <>
      <div>
        <span className="mb-1 block text-xs text-neutral-400">Teile und Reihenfolge. Jeder Teil beginnt auf einer neuen Seite.</span>
        <div className="space-y-2">
          {m.parts.map((p, i) => (
            <div key={p.key} className="rounded-lg border border-neutral-800 p-2">
              <div className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="size-4 accent-amber-500" aria-label={`${p.title} zeigen`} checked={p.on || p.key === "angebot"} disabled={p.key === "angebot"} onChange={(e) => patch(i, { on: e.target.checked })} />
                <button type="button" aria-expanded={open === p.key} className="min-w-0 flex-1 truncate text-left" onClick={() => setOpen(open === p.key ? "" : p.key)}>{p.title}</button>
                <button type="button" className={small} disabled={i === 0} onClick={() => set({ parts: swap(m.parts, i, i - 1) })} aria-label={`${p.title} nach oben`}>↑</button>
                <button type="button" className={small} disabled={i === m.parts.length - 1} onClick={() => set({ parts: swap(m.parts, i, i + 1) })} aria-label={`${p.title} nach unten`}>↓</button>
              </div>
              {open === p.key && (
                <div className="mt-3 space-y-3">
                  <Labeled label="Überschrift" help={FOLDER_PARTS[p.key].help}><input className="input" maxLength={80} value={p.title} onChange={(e) => patch(i, { title: e.target.value })} /></Labeled>
                  <VarText label="Text darüber" value={p.before} onChange={(before) => patch(i, { before })} vars={vars} />
                  <VarText label="Text darunter" value={p.after} onChange={(after) => patch(i, { after })} vars={vars} />
                </div>
              )}
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-neutral-500">Angebot und Preise sind immer dabei, sonst wäre unklar, was bestätigt wird. Die Bestätigung steht unter „{FOLDER_PARTS.beistellung.title}“, wenn dieser Teil an erster Stelle steht, sonst auf der ersten Seite.</p>
      </div>
      <p className="rounded-lg border border-amber-700 bg-amber-950/30 p-3 text-xs">Den Text zur verbindlichen Bestätigung bitte rechtlich prüfen lassen. AGB und Stornobedingungen könnt ihr als eigenen Text-Baustein ergänzen.</p>
      <Labeled label="Bestätigung: Überschrift"><input className="input" maxLength={120} value={m.confirmTitle} onChange={(e) => set({ confirmTitle: e.target.value })} /></Labeled>
      <VarText label="Bestätigung: Text über dem Knopf" rows={5} max={2000} value={m.confirmText} onChange={(confirmText) => set({ confirmText })} vars={{ angebot: "Angebotsnummer", summe: "Bruttosumme" }} />
    </>
  );
}

function DocsTab({ d, base, doc, setDoc, open, setOpen, set }: { d: DocDesign; base: DocDesign; doc: DocKey; setDoc: (k: DocKey) => void; open: string | null; setOpen: (id: string | null) => void; set: (x: Partial<DocDesign>) => void }) {
  const [adding, setAdding] = useState(false);
  const c = d.docs[doc];
  const vars = docVars(doc);
  const setConfig = (x: Partial<DocConfig>) => set({ docs: { ...d.docs, [doc]: { ...c, ...x } } });
  const setBlocks = (blocks: DocBlock[]) => setConfig({ blocks });
  const patch = (id: string, p: Partial<DocBlock>) => setBlocks(c.blocks.map((b) => (b.id === id ? { ...b, ...p } : b)));
  const setFolder = (m: Partial<FolderConfig>) => set({ mappe: { ...d.mappe, ...m } });
  const add = (t: DocBlockType) => {
    const b = newDocBlock(doc, t, uid());
    // Eine Titelseite gehört nach vorn, alles andere ans Ende
    setBlocks(t === "titelseite" ? [b, ...c.blocks] : [...c.blocks, b]);
    setOpen(b.id);
    setAdding(false);
  };
  const ownLogo = c.logo !== "standard" && c.logo !== "keins";
  const [pickLogo, setPickLogo] = useState(false);
  return (
    <div className="space-y-3">
      <Labeled label="Dokument" help={DOCS[doc].help}>
        <select className="input" value={doc} onChange={(e) => { setDoc(e.target.value as DocKey); setOpen(null); setPickLogo(false); }}>
          {([["kunde", "Für Kunden"], ["intern", "Intern und Lieferanten"]] as const).map(([g, l]) => <optgroup key={g} label={l}>{DOC_KEYS.filter((k) => DOCS[k].group === g).map((k) => <option key={k} value={k}>{DOCS[k].label}</option>)}</optgroup>)}
        </select>
      </Labeled>
      <div className="grid grid-cols-2 gap-3">
        <Select label="Briefpapier" value={c.paper} onChange={(paper) => setConfig({ paper })} options={[["standard", `Standard (${d.papers.find((p) => p.id === d.paper)?.name ?? "keins"})`], ["keins", "keins"], ...d.papers.map((p) => [p.id, p.name] as [string, string])]} />
        <Select label="Logo" value={ownLogo || pickLogo ? "eigenes" : c.logo} onChange={(v) => { setPickLogo(v === "eigenes"); if (v !== "eigenes") setConfig({ logo: v }); }} options={[["standard", "Standard"], ["eigenes", "anderes Logo"], ["keins", "keins"]]} />
      </div>
      {(ownLogo || pickLogo) && <ImagePicker label="Logo für dieses Dokument" value={ownLogo ? c.logo : ""} onChange={(id) => { setConfig({ logo: id || "standard" }); setPickLogo(!id); }} />}

      {c.blocks.map((b, i) => {
        const def = DOC_BLOCKS[b.type];
        const isOpen = open === b.id;
        const fixed = DOCS[doc].fixed.includes(b.type);
        const hint = emptyReason(b);
        const fields = blockFields(doc, b.type);
        const first = str(b, "title") || str(b, "text") || str(b, "left");
        return (
          <div key={b.id} id={`baustein-${b.id}`} className={`rounded-xl border ${isOpen ? "border-amber-500" : "border-neutral-700"}`}>
            <div className="flex items-center gap-1 p-2">
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : b.id)} className={`min-w-0 flex-1 px-1 text-left ${b.hidden ? "opacity-50" : ""}`}>
                <span className="block text-sm font-semibold">{def.label}{b.hidden && " (ausgeblendet)"}</span>
                <span className="block truncate text-xs text-neutral-400">{hint ? <span className="text-amber-300">{hint}</span> : first.replace(/\{(\w+)\}/g, (m, k: string) => (vars[k as keyof typeof vars] ? `[${vars[k as keyof typeof vars]}]` : m)) || def.help}</span>
              </button>
              <button type="button" className={small} disabled={i === 0} onClick={() => setBlocks(swap(c.blocks, i, i - 1))} aria-label={`${def.label} nach oben`}>↑</button>
              <button type="button" className={small} disabled={i === c.blocks.length - 1} onClick={() => setBlocks(swap(c.blocks, i, i + 1))} aria-label={`${def.label} nach unten`}>↓</button>
            </div>
            {isOpen && (
              <div className="space-y-4 border-t border-neutral-800 p-3">
                {b.type === "mappentitel" && <Labeled label="Name der Mappe" help="Steht auch im Dateinamen des PDFs"><input className="input" maxLength={80} value={d.mappe.title} onChange={(e) => setFolder({ title: e.target.value })} /></Labeled>}
                {b.type === "kurztext" && <VarText label={`Vorlage für den Kurztext, höchstens ${MAX_SUMMARY} Zeichen`} help="Je Angebot kann das Büro einen eigenen Text eintragen." max={MAX_SUMMARY} rows={5} value={d.mappe.summary} onChange={(summary) => setFolder({ summary })} vars={{ veranstaltung: "Veranstaltung", ort: "Ort", termin: "Termin", veranstalter: "Veranstalter", paket: "Paket", paketbeschreibung: "Beschreibung des Pakets", addons: "Add-ons" }} />}
                {b.type === "inhalt" && doc === "mappe" ? <FolderContent m={d.mappe} set={setFolder} /> : !fields.length && !["kurztext", "mappentitel"].includes(b.type) && <p className="text-sm text-neutral-400">{def.help}. Hier gibt es nichts einzustellen, nur die Position.</p>}
                {fields.map((f) => <FieldInput key={f.key} f={f} value={b.data[f.key]} onChange={(v) => patch(b.id, { data: { ...b.data, [f.key]: v } })} vars={vars} />)}
                <div className="flex flex-wrap gap-2 border-t border-neutral-800 pt-3">
                  {fixed ? <span className="text-xs text-neutral-500">Gehört immer dazu und kann nicht ausgeblendet werden.</span> : <button type="button" className="btn-ghost !px-3 !py-1.5" onClick={() => patch(b.id, { hidden: !b.hidden })}>{b.hidden ? "Einblenden" : "Ausblenden"}</button>}
                  {!def.core && <button type="button" className="btn-ghost !px-3 !py-1.5" onClick={() => { const n = { ...structuredClone(b), id: uid() }; setBlocks([...c.blocks.slice(0, i + 1), n, ...c.blocks.slice(i + 1)]); setOpen(n.id); }}>Verdoppeln</button>}
                  {!def.core && <button type="button" className="btn-ghost !border-red-900 !px-3 !py-1.5 text-red-400" onClick={() => { setBlocks(c.blocks.filter((x) => x.id !== b.id)); setOpen(null); }}>Entfernen</button>}
                </div>
              </div>
            )}
          </div>
        );
      })}
      {adding ? (
        <div className="rounded-xl border border-neutral-700 p-2">
          {FREE.map((t) => (
            <button key={t} type="button" className="block w-full rounded-lg px-3 py-2 text-left hover:bg-neutral-800" onClick={() => add(t)}>
              <span className="block text-sm font-semibold">{DOC_BLOCKS[t].label}</span>
              <span className="block text-xs text-neutral-400">{DOC_BLOCKS[t].help}</span>
            </button>
          ))}
          <button type="button" className="px-3 py-2 text-sm text-neutral-400 hover:text-white" onClick={() => setAdding(false)}>Abbrechen</button>
        </div>
      ) : (
        <button type="button" className="btn-ghost w-full" onClick={() => setAdding(true)}>+ Baustein hinzufügen</button>
      )}
      <button type="button" className="text-xs text-neutral-400 hover:text-white" onClick={() => { set({ docs: { ...d.docs, [doc]: base.docs[doc] }, ...(doc === "mappe" ? { mappe: base.mappe } : {}) }); setOpen(null); }}>Dieses Dokument auf die Vorgabe zurücksetzen</button>
    </div>
  );
}

function PaperCard({ p, onChange, onRemove }: { p: Paper; onChange: (p: Partial<Paper>) => void; onRemove: () => void }) {
  const size = (k: keyof typeof PAPER_LIMITS, label: string) => (
    <Labeled label={label}><input type="number" className="input" min={PAPER_LIMITS[k][0]} max={PAPER_LIMITS[k][1]} step={0.5} value={p[k]} onChange={(e) => { const v = e.target.valueAsNumber; if (Number.isFinite(v)) onChange({ [k]: v }); }} /></Labeled>
  );
  const check = (k: "complete" | "preprinted", label: string) => <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-amber-500" checked={p[k]} onChange={(e) => onChange({ [k]: e.target.checked })} />{label}</label>;
  return (
    <div className="space-y-4 rounded-xl border border-neutral-700 p-3">
      <Labeled label="Name"><input className="input" maxLength={60} value={p.name} onChange={(e) => onChange({ name: e.target.value })} /></Labeled>
      <ImagePicker label="Bild der ersten Seite (A4 hoch, am besten 2480 × 3508 Pixel)" value={p.image} onChange={(image) => onChange({ image })} />
      {p.url && !p.image && <p className="text-xs text-neutral-400">Zurzeit wird die früher eingetragene Bild-Adresse genutzt.</p>}
      <Select label="Weitere Seiten" value={p.follow} options={opts(FOLLOW)} onChange={(v) => onChange({ follow: v as Paper["follow"] })} />
      {p.follow === "bild" && <ImagePicker label="Bild für weitere Seiten" value={p.imageNext} onChange={(imageNext) => onChange({ imageNext })} />}
      <div className="grid grid-cols-3 gap-2">{size("top", "Rand oben (mm)")}{size("bottom", "Rand unten (mm)")}{size("side", "Rand seitlich (mm)")}</div>
      {check("complete", "Logo, Anschrift und Fußzeile stehen schon auf dem Papier (dann druckt das System sie nicht noch einmal)")}
      {check("preprinted", "Dieses Papier liegt vorgedruckt im Drucker (beim Drucken bleibt das Bild weg, im PDF und per Mail ist es dabei)")}
      <button type="button" className="text-xs text-red-400 hover:underline" onClick={onRemove}>Briefpapier entfernen</button>
    </div>
  );
}

export function DocEditor(p: Props) {
  const s = useDraft({
    ...p, save: saveDocsDraft, publish: publishDocs,
    texts: { saved: "Entwurf gespeichert. Die Dokumente ändern sich erst nach dem Veröffentlichen.", published: "Veröffentlicht. Alle Dokumente nutzen jetzt diese Gestaltung." },
  });
  const { d, set } = s;
  const [tab, setTab] = useState<Tab>("dokumente");
  const [doc, setDoc] = useState<DocKey>("mappe");
  const [open, setOpen] = useState<string | null>(null);
  const select = useCallback((id: string) => {
    setTab("dokumente");
    setOpen(id);
    setTimeout(() => document.getElementById(`baustein-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
  }, []);
  const removePaper = (id: string) => set({
    papers: d.papers.filter((x) => x.id !== id),
    paper: d.paper === id ? "" : d.paper,
    docs: Object.fromEntries(DOC_KEYS.map((k) => [k, d.docs[k].paper === id ? { ...d.docs[k], paper: "standard" } : d.docs[k]])) as DocDesign["docs"],
  });

  return (
    <div className="px-4 py-6">
      <EditorHead
        s={s}
        title="Dokumente und PDFs gestalten"
        intro={<>Mappe, Angebot, Auftragsbestätigung, Rechnungen, Lieferschein und alle weiteren Dokumente. {p.liveInfo ? `Zuletzt veröffentlicht: ${p.liveInfo}.` : "Noch nichts veröffentlicht, es gilt das bisherige Aussehen."}{p.draftInfo && ` Entwurf: ${p.draftInfo}.`}</>}
      />
      <div className="mt-3 grid gap-6 xl:grid-cols-[400px_minmax(0,1fr)]">
        <div className="min-w-0 xl:max-h-[calc(100vh-11rem)] xl:overflow-y-auto xl:pr-2">
          <EditorTabs tabs={TABS} tab={tab} setTab={setTab} />

          {tab === "dokumente" && <DocsTab d={d} base={p.base} doc={doc} setDoc={setDoc} open={open} setOpen={setOpen} set={set} />}

          {tab === "aussehen" && (
            <div className="space-y-5">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-amber-500" checked={!d.accent} onChange={(e) => set({ accent: e.target.checked ? "" : p.siteAccent })} />Akzentfarbe der Kundenseiten nehmen</label>
              {d.accent && <Color label="Akzentfarbe der Dokumente" value={d.accent} onChange={(accent) => set({ accent })} />}
              <Select label="Überschriften" value={d.headColor} options={opts(HEAD_COLORS)} onChange={(v) => set({ headColor: v as DocDesign["headColor"] })} />
              <Select label="Tabellen" value={d.table} options={opts(TABLES)} onChange={(v) => set({ table: v as DocDesign["table"] })} />
              <Select label="Schrift" value={d.font} options={Object.entries(FONTS).map(([k, f]) => [k, f.label])} onChange={(v) => set({ font: v as DocDesign["font"] })} />
              <Select label="Schriftgröße" value={d.textSize} options={opts(TEXT_SIZES)} onChange={(v) => set({ textSize: v as DocDesign["textSize"] })} />
              <p className="text-xs text-neutral-500">Gilt für alle Dokumente. Ältere Rechnungen und Angebote erscheinen im neuen Aussehen, wenn ihr sie wieder öffnet. Zahlen und Positionen bleiben, wie sie waren. Verschickte PDFs ändern sich nicht.</p>
            </div>
          )}

          {tab === "papier" && (
            <div className="space-y-5">
              <ImagePicker label="Logo für Dokumente (leer = Logo der Kundenseiten)" value={d.logo} onChange={(logo) => set({ logo })} />
              <Select label="Größe des Logos" value={d.logoSize} options={opts(LOGO_SIZES)} onChange={(v) => set({ logoSize: v as DocDesign["logoSize"] })} />
              <Select label="Briefpapier für alle Dokumente" help="Unter „Dokumente“ kann jedes Dokument ein anderes Papier bekommen." value={d.paper} options={[["", "keins"], ...d.papers.map((x) => [x.id, x.name] as [string, string])]} onChange={(paper) => set({ paper })} />
              <h2 className="font-semibold">Eure Briefpapiere</h2>
              {d.papers.map((x) => <PaperCard key={x.id} p={x} onChange={(v) => set({ papers: d.papers.map((o) => (o.id === x.id ? { ...o, ...v } : o)) })} onRemove={() => removePaper(x.id)} />)}
              {d.papers.length < 10 && <button type="button" className="btn-ghost w-full" onClick={() => { const n = { ...newPaper(uid()), name: `Briefpapier ${d.papers.length + 1}` }; set({ papers: [...d.papers, n], paper: d.papers.length ? d.paper : n.id }); }}>+ Briefpapier hinzufügen</button>}
            </div>
          )}

          {tab === "fuss" && (
            <div className="space-y-5">
              <Select label="Fußzeile" value={d.footerStyle} options={opts(FOOTERS)} onChange={(v) => set({ footerStyle: v as DocDesign["footerStyle"] })} />
              {d.footerStyle === "zeile" && <VarText label="Text" max={500} value={d.footerText} onChange={(footerText) => set({ footerText })} vars={COMPANY} />}
              {d.footerStyle === "spalten" && d.footerCols.map((c, i) => <VarText key={i} label={["Linke Spalte", "Mittlere Spalte", "Rechte Spalte"][i]} max={500} value={c} onChange={(v) => set({ footerCols: d.footerCols.map((o, n) => (n === i ? v : o)) as DocDesign["footerCols"] })} vars={COMPANY} />)}
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-amber-500" checked={d.pageNumbers} onChange={(e) => set({ pageNumbers: e.target.checked })} />Seitenzahlen, wenn ein PDF mehrere Seiten hat</label>
              <p className="text-xs text-neutral-500">Auf Rechnungen muss eure Steuernummer oder USt-IdNr. stehen, zum Beispiel hier. Firmenname, Anschrift und Bank kommen aus den <Link href="/backoffice/einstellungen" className="text-amber-400 hover:underline">Firmendaten</Link>.</p>
            </div>
          )}

          <Versions s={s} before={p.before} onLoad={() => setOpen(null)} />
        </div>
        <PreviewFrame src="/vorschau/dokument" title="Vorschau des Dokuments" design={d} page={doc} onSelect={select} show={open} wide={820} />
      </div>
    </div>
  );
}
