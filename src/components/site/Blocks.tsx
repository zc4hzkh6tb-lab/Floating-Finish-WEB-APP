import { imageUrl, links, safeUrl, socialLinks, youtubeId, type Block, type Design, type Item } from "@/lib/design";
import { SocialIcons } from "./SiteShell";
import { Video } from "./Video";

/* eslint-disable @next/next/no-img-element -- Bilder kommen fertig verkleinert aus der Datenbank */

const s = (b: Block, k: string) => (typeof b.data[k] === "string" ? (b.data[k] as string) : "");
const list = (b: Block, k: string) => (Array.isArray(b.data[k]) ? (b.data[k] as Item[]) : []);

const Title = ({ t }: { t: string }) => (t ? <h2 className="text-2xl font-bold sm:text-3xl">{t}</h2> : null);
const Text = ({ t, className = "" }: { t: string; className?: string }) => (t ? <p className={`whitespace-pre-line leading-relaxed ${className}`}>{t}</p> : null);

function Buttons({ items, center, onAccent }: { items: Item[]; center?: boolean; onAccent?: boolean }) {
  const l = links(items);
  if (!l.length) return null;
  // Auf Flächen in der Akzentfarbe wäre der normale Knopf unsichtbar
  const first = onAccent ? { background: "var(--ff-on-accent)", color: "var(--ff-accent)" } : undefined;
  return <div className={`flex flex-wrap gap-3 ${center ? "justify-center" : ""}`}>{l.map((b, i) => <a key={i} href={b.url} style={i === 0 ? first : undefined} className={i === 0 ? "btn-primary" : "rounded-lg border border-current/40 px-5 py-2.5 font-medium transition hover:border-current"}>{b.label}</a>)}</div>;
}

function Hero({ b }: { b: Block }) {
  const image = s(b, "image");
  const height = { klein: "min-h-[240px] py-10", mittel: "min-h-[380px] py-14", gross: "min-h-[70vh] py-16" }[s(b, "height")] ?? "min-h-[70vh] py-16";
  return (
    <section className={`relative flex items-center justify-center overflow-hidden px-4 text-center ${height}`} style={image ? { color: "#fff", textShadow: "0 1px 12px rgb(0 0 0 / .5)" } : undefined}>
      {image && (
        <>
          <img src={imageUrl(image)} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div aria-hidden className="absolute inset-0 bg-[#000]" style={{ opacity: Number(s(b, "shade")) / 100 }} />
        </>
      )}
      <div className="relative max-w-3xl">
        {s(b, "kicker") && <p className={`text-sm uppercase tracking-widest ${image ? "" : "text-amber-400"}`}>{s(b, "kicker")}</p>}
        {s(b, "title") && <h1 className="mt-4 text-4xl font-bold sm:text-5xl">{s(b, "title")}</h1>}
        <Text t={s(b, "text")} className={`mt-6 text-lg ${image ? "" : "text-neutral-400"}`} />
        <div className="mt-10" style={image ? { textShadow: "none" } : undefined}><Buttons items={list(b, "buttons")} center /></div>
      </div>
    </section>
  );
}

function Inner({ b, d }: { b: Block; d: Design }) {
  const accent = b.tone === "akzent";
  const soft = accent ? "" : "text-neutral-300";
  const title = s(b, "title");
  const text = s(b, "text");
  switch (b.type) {
    case "text": {
      const mid = s(b, "align") === "mitte";
      return <div className={`max-w-3xl space-y-4 ${mid ? "mx-auto text-center" : ""}`}><Title t={title} /><Text t={text} className={soft} /></div>;
    }
    case "imageText":
      return (
        <div className={`grid items-center gap-8 ${s(b, "image") ? "md:grid-cols-2" : ""}`}>
          {s(b, "image") && <img src={imageUrl(s(b, "image"))} alt="" loading="lazy" className={`w-full rounded-xl object-cover ${s(b, "side") === "rechts" ? "md:order-2" : ""}`} />}
          <div className="space-y-4"><Title t={title} /><Text t={text} className={soft} /><Buttons items={list(b, "buttons")} onAccent={accent} /></div>
        </div>
      );
    case "cards": {
      const items = list(b, "items");
      return (
        <div className="space-y-6">
          <Title t={title} />
          <div className={`grid gap-4 sm:grid-cols-2 ${items.length === 2 || items.length === 4 ? "" : "lg:grid-cols-3"}`}>
            {items.map((i, n) => {
              const url = safeUrl(i.url);
              const inner = <>{i.image && <img src={imageUrl(i.image)} alt="" loading="lazy" className="aspect-video w-full object-cover" />}<div className="space-y-2 p-4">{i.title && <h3 className="text-lg font-semibold">{i.title}</h3>}<Text t={i.text} className="text-sm text-neutral-400" /></div></>;
              const cls = "block overflow-hidden rounded-xl border border-neutral-700 bg-neutral-900 text-neutral-100";
              return url ? <a key={n} href={url} className={`${cls} transition hover:border-amber-500`}>{inner}</a> : <div key={n} className={cls}>{inner}</div>;
            })}
          </div>
        </div>
      );
    }
    case "gallery":
      return (
        <div className="space-y-6">
          <Title t={title} />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {list(b, "items").filter((i) => i.image).map((i, n) => <figure key={n}><img src={imageUrl(i.image)} alt={i.title} loading="lazy" className="aspect-[4/3] w-full rounded-lg object-cover" />{i.title && <figcaption className="mt-1 text-xs opacity-75">{i.title}</figcaption>}</figure>)}
          </div>
        </div>
      );
    case "video": {
      const id = youtubeId(s(b, "url"));
      return id ? <div className="mx-auto max-w-3xl space-y-6"><Title t={title} /><Video id={id} image={s(b, "image")} title={title} /></div> : null;
    }
    case "logos":
      return (
        <div className="space-y-6 text-center">
          <Title t={title} />
          <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-6">
            {list(b, "items").filter((i) => i.image).map((i, n) => {
              const url = safeUrl(i.url);
              const img = <img src={imageUrl(i.image)} alt={i.title} title={i.title} loading="lazy" className="h-16 w-auto max-w-40 object-contain" />;
              return url ? <a key={n} href={url} target="_blank" rel="noopener noreferrer">{img}</a> : <span key={n}>{img}</span>;
            })}
          </div>
        </div>
      );
    case "faq":
      return (
        <div className="mx-auto max-w-3xl space-y-6">
          <Title t={title} />
          <div className="space-y-2">
            {list(b, "items").filter((i) => i.title).map((i, n) => <details key={n} className="rounded-xl border border-neutral-700 bg-neutral-900 text-neutral-100"><summary className="cursor-pointer px-4 py-3 font-medium">{i.title}</summary><Text t={i.text} className="px-4 pb-4 text-neutral-300" /></details>)}
          </div>
        </div>
      );
    case "cta":
      return <div className="mx-auto max-w-3xl space-y-5 text-center"><Title t={title} /><Text t={text} className={soft} /><Buttons items={list(b, "buttons")} center onAccent={accent} /></div>;
    case "social":
      return <div className="mx-auto max-w-3xl space-y-5 text-center"><Title t={title} /><Text t={text} className={soft} /><SocialIcons d={d} big /></div>;
    default:
      return null;
  }
}

/** Bausteine, die (noch) nichts zeigen würden. Der Editor weist darauf hin, die Seite lässt sie weg. */
export function emptyReason(b: Block, d: Design): string | null {
  if (b.type === "video" && !youtubeId(s(b, "url"))) return s(b, "url") ? "Den YouTube-Link erkenne ich nicht" : "Es fehlt noch der YouTube-Link";
  if (b.type === "social" && !socialLinks(d).length) return "Unter „Social Media“ ist noch kein Kanal eingetragen";
  if ((b.type === "gallery" || b.type === "logos") && !list(b, "items").some((i) => i.image)) return "Es fehlt noch ein Bild";
  if (b.type === "faq" && !list(b, "items").some((i) => i.title)) return "Es fehlt noch eine Frage";
  if (b.type === "cards" && !list(b, "items").some((i) => i.title || i.text || i.image)) return "Es fehlt noch eine Kachel";
  if (["text", "cta", "imageText", "hero"].includes(b.type) && !s(b, "title") && !s(b, "text") && !s(b, "image")) return "Noch ohne Inhalt";
  return null;
}

export function Blocks({ blocks, d }: { blocks: Block[]; d: Design }) {
  return blocks.filter((b) => !b.hidden && !emptyReason(b, d)).map((b) =>
    b.type === "hero" ? (
      <div key={b.id} data-block={b.id}><Hero b={b} /></div>
    ) : (
      <section key={b.id} data-block={b.id} className={`px-4 py-10 ${b.tone === "abgesetzt" ? "bg-neutral-800/50" : ""}`} style={b.tone === "akzent" ? { background: "var(--ff-accent)", color: "var(--ff-on-accent)" } : undefined}>
        <div className="mx-auto max-w-5xl"><Inner b={b} d={d} /></div>
      </section>
    ),
  );
}
