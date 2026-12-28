import type { CSSProperties, ReactNode } from "react";
import { FONTS, imageUrl, inkOnWhite, onColor, type Item } from "@/lib/design";
import { companyVars, fillDoc, lookAccent, lookLogo, lookPaper, type DocBlock, type DocKey, type DocLook, type Paper } from "@/lib/docDesign";

/* eslint-disable @next/next/no-img-element -- Bilder kommen fertig verkleinert aus der Datenbank */

export type ProjectInfo = {
  number: number;
  eventName: string;
  organizer: string;
  location: string;
  days: string[];
  contact: string;
  owner: string | null;
  updatedAt: string | null; // ISO
};
export type Vars = Record<string, string | number | null | undefined>;

const SYSTEM = "ui-sans-serif, system-ui, sans-serif";
const TEXT = { klein: "12px", normal: "13px", gross: "15px" };
const LOGO = { klein: "h-9", mittel: "h-12", gross: "h-20" };
const ALIGN: Record<string, string> = { links: "text-left", mitte: "text-center", rechts: "text-right" };
const SIDE: Record<string, string> = { links: "mr-auto", mitte: "mx-auto", rechts: "ml-auto" };
const mm = (v: number) => `${v}mm`;

/** Platzhalter für jedes Dokument zu einem Job. */
export const projectVars = (p: ProjectInfo): Vars => ({
  projekt: `#${p.number}`, veranstaltung: p.eventName, veranstalter: p.organizer, ort: p.location, termin: p.days.join(", "), ansprechpartner: p.contact.split(" · ")[0] ?? "",
});

/** Text mit **fetten** Stellen. */
export function Rich({ children }: { children: string }) {
  return children.split(/(\*\*[^*\n]+\*\*)/).map((x, i) => (/^\*\*[^*]+\*\*$/.test(x) ? <b key={i}>{x.slice(2, -2)}</b> : x));
}

const paperImage = (p: Paper) => (p.image ? imageUrl(p.image) : p.url) || undefined;
const nextImage = (p: Paper) => (p.follow === "gleich" ? paperImage(p) : p.follow === "bild" && p.imageNext ? imageUrl(p.imageNext) : undefined);

export function DocLogo({ look, doc, className = "", center }: { look: DocLook; doc: DocKey; className?: string; center?: boolean }) {
  const id = lookLogo(look, doc);
  if (id === null) return null;
  return id ? <img src={imageUrl(id)} alt={look.logoText} className={`${LOGO[look.d.logoSize]} max-w-72 object-contain ${center ? "object-center" : ""} ${className}`} /> : <div className="text-xl font-bold">{look.logoText}</div>;
}

/** Fußzeile. Im PDF steht sie auf jeder Seite ganz unten. */
function Footer({ look, vars }: { look: DocLook; vars: Vars }) {
  const d = look.d;
  const cols = d.footerCols.map((c) => fillDoc(c, vars));
  const line = fillDoc(d.footerText, vars);
  if (d.footerStyle === "keine" || (d.footerStyle === "zeile" ? !line : !cols.some(Boolean))) return null;
  return (
    <div data-doc-footer className="px-6 pb-4 sm:px-[var(--doc-side)]">
      <div className="border-t border-neutral-300 pt-2 text-[10px] leading-snug text-neutral-500">
        {d.footerStyle === "zeile" ? <p className="whitespace-pre-line text-center"><Rich>{line}</Rich></p> : <div className="grid grid-cols-3 gap-4">{cols.map((c, i) => <div key={i} className="whitespace-pre-line"><Rich>{c}</Rich></div>)}</div>}
      </div>
    </div>
  );
}

/**
 * Blatt für alle Dokumente. Jede Seite steckt in einem data-doc-page, daraus macht src/lib/pdf.ts das PDF:
 * Briefpapier, Ränder und Fußzeile gelten dort für jede A4-Seite.
 */
export function DocFrame({ doc, look, vars, controls, children, after }: { doc: DocKey; look: DocLook; vars: Vars; controls?: ReactNode; children: ReactNode; after?: ReactNode }) {
  const d = look.d;
  const paper = lookPaper(look, doc);
  const accent = lookAccent(look);
  const f = FONTS[d.font];
  const m = paper ?? { top: 10.5, bottom: 0, side: 10.5 };
  const first = paper ? paperImage(paper) : undefined;
  const next = paper ? nextImage(paper) : undefined;
  return (
    <div
      data-doc-sheet
      data-table={d.table}
      data-head={d.headColor}
      data-paper={first}
      data-paper-next={next}
      data-preprinted={paper?.preprinted || undefined}
      data-top={m.top}
      data-bottom={m.bottom}
      data-side={m.side}
      data-numbers={d.pageNumbers || undefined}
      className="mx-auto min-h-screen max-w-3xl bg-white text-black print:max-w-none"
      style={{
        "--ff-accent": accent, "--ff-on-accent": onColor(accent), "--doc-head": inkOnWhite(accent), "--ff-head": f.head || f.body || SYSTEM, "--doc-side": mm(m.side), "--doc-top": mm(m.top), "--doc-top-phone": `${m.top / 2.1}vw`, "--doc-bottom": `max(2rem, min(${mm(m.bottom)}, ${m.bottom / 2.1}vw))`,
        "--doc-paper": first ? `url("${first}")` : "none", "--doc-paper-next": next ? `url("${next}")` : "none",
        fontFamily: f.body || SYSTEM, fontSize: TEXT[d.textSize],
      } as CSSProperties}
    >
      {controls && <div className="flex flex-wrap items-center gap-2 border-b border-neutral-300 px-6 py-3 text-[13px] print:hidden sm:px-10">{controls}</div>}
      {children}
      {!paper?.complete && <Footer look={look} vars={{ ...companyVars(look.company), ...vars }} />}
      {after}
    </div>
  );
}

/** Eine Seite. Ist der Inhalt länger als A4, verteilt ihn das PDF auf mehrere Seiten. */
export function DocPage({ children, id, bare, tight }: { children: ReactNode; id?: string; bare?: boolean; tight?: boolean }) {
  const pad = bare ? "" : `px-6 pt-[max(2rem,var(--doc-top-phone))] sm:px-[var(--doc-side)] sm:pt-[var(--doc-top)] ${tight ? "pb-4" : "pb-8"} print:p-0`;
  return <section id={id} data-doc-page data-doc-bare={bare || undefined} className={`relative scroll-mt-4 print:break-before-page first:print:break-before-auto ${pad}`}>{children}</section>;
}

const val = (b: DocBlock, k: string) => (typeof b.data[k] === "string" ? (b.data[k] as string) : "");

function Cover({ b, look, doc, vars }: { b: DocBlock; look: DocLook; doc: DocKey; vars: Vars }) {
  const image = val(b, "image") || (val(b, "fallback") === "start" ? look.hero : "");
  const full = val(b, "layout") === "voll" && !!image;
  const t = (k: string) => fillDoc(val(b, k), vars);
  return (
    <div className={`relative flex h-[1123px] flex-col overflow-hidden ${full ? "text-white" : ""}`}>
      {full && <><img src={imageUrl(image)} alt="" className="absolute inset-0 h-full w-full object-cover" /><div className="absolute inset-0 bg-black/55" /></>}
      <div className="relative px-6 pt-12 sm:px-16 sm:pt-16">{val(b, "logo") !== "nein" && <DocLogo look={look} doc={doc} className="h-20" />}</div>
      {image && !full && <img src={imageUrl(image)} alt="" className="relative mt-12 h-[440px] w-full object-cover" />}
      <div className={`relative px-6 pb-16 sm:px-16 ${full ? "mt-auto" : image ? "mt-12" : "my-auto"}`}>
        {t("kicker") && <p className={`text-base font-bold uppercase tracking-wide ${full ? "" : "text-neutral-600"}`}><Rich>{t("kicker")}</Rich></p>}
        {t("title") && <h1 className="mt-2 break-words text-5xl leading-tight font-bold"><Rich>{t("title")}</Rich></h1>}
        <div className="mt-6 h-1.5 w-24" style={{ background: "var(--ff-accent)" }} />
        {t("text") && <p className="mt-6 whitespace-pre-line text-lg leading-relaxed"><Rich>{t("text")}</Rich></p>}
      </div>
    </div>
  );
}

/** Freie Bausteine. Gibt null zurück, wenn es nichts zu zeigen gibt. */
export function freeBlock(b: DocBlock, look: DocLook, vars: Vars): ReactNode {
  const t = (k: string) => fillDoc(val(b, k), vars);
  if (b.type === "text") {
    const [title, text, style] = [t("title"), t("text"), val(b, "look")];
    if (!title && !text) return null;
    const box = style === "rahmen" ? "rounded border border-neutral-400 p-3" : style === "flaeche" ? "rounded p-3" : style === "klein" ? "text-[0.8em] leading-snug" : "";
    return (
      <div className={`${box} ${ALIGN[val(b, "align")] ?? ""}`} style={style === "flaeche" ? { background: "color-mix(in srgb, var(--ff-accent) 14%, white)" } : undefined}>
        {title && <h2 className="mb-1 text-[1.15em] font-bold"><Rich>{title}</Rich></h2>}
        {text.split(/\n{2,}/).map((p, i) => <p key={i} className={`whitespace-pre-line ${i ? "mt-2" : ""}`}><Rich>{p}</Rich></p>)}
      </div>
    );
  }
  if (b.type === "spalten") {
    if (!t("left") && !t("right")) return null;
    return <div className="grid gap-6 sm:grid-cols-2">{["left", "right"].map((k) => <p key={k} className="whitespace-pre-line"><Rich>{t(k)}</Rich></p>)}</div>;
  }
  if (b.type === "bild") {
    const image = val(b, "image") || (val(b, "fallback") === "start" ? look.hero : "");
    if (!image) return null;
    const crop = val(b, "crop") === "streifen";
    return (
      <figure className={SIDE[val(b, "align")]} style={{ width: `${val(b, "width")}%` }} data-keep>
        <img src={imageUrl(image)} alt={t("title")} className={`w-full rounded-lg ${crop ? "h-56 object-cover" : "h-auto"}`} />
        {t("title") && <figcaption className="mt-1 text-xs text-neutral-600">{t("title")}</figcaption>}
      </figure>
    );
  }
  if (b.type === "logos") {
    const items = (b.data.items as Item[]).filter((i) => i.image);
    if (!items.length) return null;
    return (
      <div data-keep>
        {t("title") && <p className="mb-2 text-xs text-neutral-600">{t("title")}</p>}
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">{items.map((i, n) => <img key={n} src={imageUrl(i.image)} alt="" className={`${val(b, "size") === "klein" ? "h-7" : val(b, "size") === "gross" ? "h-16" : "h-11"} max-w-48 object-contain`} />)}</div>
      </div>
    );
  }
  if (b.type === "unterschrift") {
    const names = [t("left"), t("right")];
    if (!names.some(Boolean)) return null;
    return <div className="grid grid-cols-2 gap-12 pt-14 text-xs" data-keep>{names.map((x, i) => (x ? <div key={i} className="border-t border-black pt-1">{x}</div> : <div key={i} />))}</div>;
  }
  if (b.type === "abstand") {
    const h = val(b, "size") === "klein" ? "h-3" : val(b, "size") === "gross" ? "h-16" : "h-8";
    return <div className={`flex items-center ${h}`} data-keep>{val(b, "line") === "ja" && <div className="w-full border-t border-neutral-400" />}</div>;
  }
  return null;
}

/** Verteilt Bausteine auf Seiten. render liefert die festen Bausteine des jeweiligen Dokuments. */
export function DocPages({ blocks, look, doc, vars, render, beforeContent }: { blocks: DocBlock[]; look: DocLook; doc: DocKey; vars: Vars; beforeContent?: ReactNode; render: (b: DocBlock) => ReactNode | { pages: ReactNode } }) {
  const out: ReactNode[] = [];
  let page: ReactNode[] = [];
  const flush = () => {
    if (page.length) out.push(<DocPage key={`s${out.length}`}>{page}</DocPage>);
    page = [];
  };
  for (const b of blocks) {
    if (b.hidden) continue;
    if (b.type === "seite") { flush(); continue; }
    if (b.type === "titelseite") {
      flush();
      out.push(<DocPage key={b.id} bare><div data-block={b.id}><Cover b={b} look={look} doc={doc} vars={vars} /></div></DocPage>);
      continue;
    }
    if (b.type === "inhalt" && beforeContent) page.push(<div key="davor" className="mt-6">{beforeContent}</div>);
    const node = freeBlock(b, look, vars) ?? render(b);
    if (node && typeof node === "object" && "pages" in node) { flush(); out.push(<div key={b.id} data-block={b.id} className="contents">{node.pages}</div>); continue; }
    if (node) page.push(<div key={b.id} data-block={b.id} className={page.length ? "mt-6" : ""}>{node}</div>);
  }
  flush();
  return out;
}

const cell = (k: string, v: ReactNode) => (
  <div key={k}>
    <div className="text-[10px] uppercase tracking-wide text-neutral-500">{k}</div>
    <div className="font-medium">{v || "–"}</div>
  </div>
);

export function ProjectBox({ p }: { p: ProjectInfo }) {
  return (
    <div className="grid grid-cols-3 gap-x-4 gap-y-2 rounded border border-neutral-400 p-3 text-xs" data-keep>
      {cell("Projekt", `#${p.number} · ${p.eventName}`)}
      {cell("Veranstalter", p.organizer)}
      {cell("Ort", p.location)}
      {cell("Termin", p.days.length ? <>{p.days.map((d) => <div key={d}>{d}</div>)}</> : "")}
      {cell("Ansprechpartner", p.contact)}
      {cell("Bearbeiter", p.owner)}
      {cell("Bearbeitet am", p.updatedAt ? new Date(p.updatedAt).toLocaleDateString("de-DE") : "")}
    </div>
  );
}

function Head({ b, look, doc, recipient }: { b: DocBlock; look: DocLook; doc: DocKey; recipient: string[] }) {
  const c = look.company;
  const own = !lookPaper(look, doc)?.complete;
  const layout = val(b, "layout");
  const sender = val(b, "sender") !== "nein" && own;
  const company = val(b, "company") !== "nein" && own && <><div className="whitespace-pre-line text-xs">{c.address}</div><div className="text-xs">{c.contact}</div></>;
  const logo = own && <DocLogo look={look} doc={doc} center={layout === "mitte"} className={layout === "rechts" ? "mb-1 ml-auto object-right" : layout === "mitte" ? "mx-auto" : "object-left"} />;
  const to = <div className="whitespace-pre-line">{recipient.filter(Boolean).join("\n")}</div>;
  return (
    <div data-keep>
      {sender && <div className="mb-8 text-xs text-neutral-600">{c.name} · {c.address.replace(/\n/g, " · ")}</div>}
      {layout !== "rechts" && logo && <div className={`mb-6 ${layout === "mitte" ? "text-center" : ""}`}>{logo}</div>}
      <div className="flex justify-between gap-6">{to}<div className="text-right">{layout === "rechts" && logo}{company}</div></div>
    </div>
  );
}

export type DocSheetProps = {
  doc: DocKey;
  look: DocLook;
  vars?: Vars;
  /** Name des Dokuments, wie ihn das System vorgibt (Platzhalter {titel}) */
  title: string;
  /** steht immer hinter dem Titel, z. B. „(storniert)“ */
  mark?: string;
  /** Zeilen neben dem Titel: Nummer, Datum, Fristen */
  meta?: string[];
  recipient?: string[];
  project?: ProjectInfo | null;
  /** Projektkopf für diese Ansicht ein- oder ausgeblendet, sonst gilt die Gestaltung */
  showProject?: boolean;
  controls?: ReactNode;
  after?: ReactNode;
  /** Inhalt aus dem Job */
  children: ReactNode;
};

/** Standarddokument: Bausteine aus der Gestaltung, Inhalt aus dem Job. */
export function DocSheet({ doc, look, vars, title, mark, meta = [], recipient = [], project, showProject, controls, after, children }: DocSheetProps) {
  const all: Vars = { ...companyVars(look.company), ...(project ? projectVars(project) : {}), titel: title, ...vars };
  const blocks = look.d.docs[doc].blocks.map((b) => (b.type === "projekt" ? { ...b, hidden: false } : b));
  const render = (b: DocBlock): ReactNode => {
    if (b.type === "kopf") return <Head b={b} look={look} doc={doc} recipient={recipient} />;
    if (b.type === "titel") {
      const size = val(b, "size");
      return (
        <div className={`flex items-end justify-between gap-6 ${look.d.docs[doc].blocks.some((x) => x.type === "kopf" && !x.hidden) ? "pt-4" : ""}`} data-keep>
          <h1 className={`font-bold ${size === "riesig" ? "text-4xl" : size === "gross" ? "text-2xl" : "text-xl"}`}>{fillDoc(val(b, "title"), all) || title}{mark ? ` ${mark}` : ""}</h1>
          <div className="shrink-0 text-right text-xs">{meta.filter(Boolean).map((m) => <div key={m}>{m}</div>)}</div>
        </div>
      );
    }
    if (b.type === "projekt") {
      if (!project) return null;
      const hidden = showProject === undefined ? look.d.docs[doc].blocks.find((x) => x.type === "projekt")?.hidden : !showProject;
      return hidden ? <p className="-mt-4 text-xs text-neutral-600">{[project.eventName, project.location, project.days.join(", ")].filter(Boolean).join(" · ")}</p> : <div className="-mt-3"><ProjectBox p={project} /></div>;
    }
    return b.type === "inhalt" ? children : null;
  };
  return (
    <DocFrame doc={doc} look={look} vars={all} controls={controls} after={after}>
      <DocPages blocks={blocks} look={look} doc={doc} vars={all} render={render} />
    </DocFrame>
  );
}
