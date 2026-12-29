import { berlinNow, imageUrl, links, liveDates, safeUrl, socialLinks, youtubeChannel, youtubeId, type Block, type Design, type Item } from "@/lib/design";
import { SocialIcons } from "./SiteShell";
import { Video } from "./Video";

/* eslint-disable @next/next/no-img-element -- Bilder kommen fertig verkleinert aus der Datenbank */

/** Pakete aus den Stammdaten, damit Texte und Preise nur an einer Stelle gepflegt werden. */
export type SitePackage = { code: string; name: string; description: string | null; priceCategory: string };

const day = (v: string) => new Date(`${v}:00Z`).toLocaleString("de-DE", { timeZone: "UTC", weekday: "short", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const privacyUrl = (d: Design) => links(d.footerLinks).find((l) => /datenschutz/i.test(l.label))?.url;
const shown = (b: Block) => list(b, "items").filter((i) => i.consent === "ja" && i.title);

const s = (b: Block, k: string) => (typeof b.data[k] === "string" ? (b.data[k] as string) : "");
const list = (b: Block, k: string) => (Array.isArray(b.data[k]) ? (b.data[k] as Item[]) : []);

const Title = ({ t }: { t: string }) => (t ? <h2 className="text-2xl font-bold sm:text-3xl">{t}</h2> : null);
const Text = ({ t, className = "" }: { t: string; className?: string }) => (t ? <p className={`whitespace-pre-line leading-relaxed ${className}`}>{t}</p> : null);

function Buttons({ items, center, onAccent, big }: { items: Item[]; center?: boolean; onAccent?: boolean; big?: boolean }) {
  const l = links(items);
  if (!l.length) return null;
  // Auf Flächen in der Akzentfarbe wäre der normale Knopf unsichtbar
  const first = onAccent ? { background: "var(--ff-on-accent)", color: "var(--ff-accent)" } : undefined;
  return <div className={`flex flex-wrap items-center gap-3 ${center ? "justify-center" : ""}`}>{l.map((b, i) => <a key={i} href={b.url} style={i === 0 ? first : undefined} className={i === 0 ? `btn-primary ${big ? "!px-8 !py-4 text-lg" : ""}` : "rounded-lg border border-current/40 px-5 py-2.5 font-medium transition hover:border-current"}>{b.label}</a>)}</div>;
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
        <div className="mt-10" style={image ? { textShadow: "none" } : undefined}><Buttons items={list(b, "buttons")} center big={s(b, "big") === "ja"} /></div>
      </div>
    </section>
  );
}

function Live({ b, d }: { b: Block; d: Design }) {
  const { current, next } = liveDates(list(b, "dates"), berlinNow());
  const channel = youtubeChannel(s(b, "channel"));
  const liveId = current ? youtubeId(current.url) : "";
  // Während eines Termins ohne passenden Link läuft der aktuelle Stream des Kanals, sonst das Ersatzvideo
  const useChannel = !!current && !liveId && !!channel;
  const id = liveId || (useChannel ? "" : youtubeId(s(b, "url")));
  const isLive = !!liveId || useChannel;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-3">
        {isLive && <p className="inline-flex items-center gap-2 rounded-full bg-[#dc2626] px-3 py-1 text-sm font-semibold text-[#fff]"><span aria-hidden className="size-2 rounded-full bg-[#fff] motion-safe:animate-pulse" />Jetzt live</p>}
        <Title t={(isLive && current?.title) || s(b, "title")} />
        <Text t={s(b, "text")} />
      </div>
      {(id || useChannel) && <Video key={id || channel} id={id} channel={channel} image={s(b, "image")} title={(isLive && current?.title) || s(b, "title")} privacy={privacyUrl(d)} />}
      {next.length > 0 && (
        <div>
          <h3 className="font-semibold">Nächste Termine</h3>
          <ul className="mt-2 divide-y divide-current/15">{next.slice(0, 4).map((x, n) => <li key={n} className="flex flex-wrap justify-between gap-x-4 py-2 text-sm"><span>{x.title}</span><time dateTime={x.from} className="opacity-75">{day(x.from)} Uhr</time></li>)}</ul>
        </div>
      )}
    </div>
  );
}

function Inner({ b, d, packages }: { b: Block; d: Design; packages: SitePackage[] }) {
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
      return id ? <div className="mx-auto max-w-3xl space-y-6"><Title t={title} /><Video id={id} image={s(b, "image")} title={title} privacy={privacyUrl(d)} /></div> : null;
    }
    case "live":
      return <Live b={b} d={d} />;
    case "packages":
      return (
        <div className="space-y-6">
          <div className="max-w-3xl space-y-3"><Title t={title} /><Text t={text} className={soft} /></div>
          <div className={`grid gap-4 sm:grid-cols-2 ${packages.length === 2 || packages.length === 4 ? "" : "lg:grid-cols-3"}`}>
            {packages.map((p) => (
              <div key={p.code} className="flex flex-col overflow-hidden rounded-xl border border-neutral-700 bg-neutral-900 text-neutral-100">
                {d.packageImages[p.code] && <img src={imageUrl(d.packageImages[p.code])} alt="" loading="lazy" className="aspect-video w-full object-cover" />}
                <div className="flex flex-1 flex-col gap-2 p-5">
                  <div className="flex items-baseline justify-between gap-3"><h3 className="text-xl font-semibold">{p.name}</h3>{s(b, "prices") !== "nein" && <span className="text-amber-400">{p.priceCategory}</span>}</div>
                  <Text t={p.description ?? ""} className="flex-1 text-sm text-neutral-300" />
                  {s(b, "button") && <a href="/buchen" aria-label={`${s(b, "button")}: ${p.name}`} className="btn-primary mt-3 text-center">{s(b, "button")}</a>}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    case "team":
      return (
        <div className="space-y-6">
          <div className="max-w-3xl space-y-3"><Title t={title} /><Text t={text} className={soft} /></div>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">
            {shown(b).map((i, n) => {
              const url = safeUrl(i.url);
              return (
                <li key={n}>
                  {i.image && <img src={imageUrl(i.image)} alt={i.title} loading="lazy" className="mb-3 aspect-[4/5] w-full rounded-xl object-cover" />}
                  <h3 className="text-lg font-semibold">{i.title}</h3>
                  {i.role && <p className="text-sm">{i.role}</p>}
                  <p className="text-sm opacity-75">{i.status === "fest" ? "Floating Finish" : "selbstständig"}</p>
                  <Text t={i.text} className="mt-2 text-sm opacity-90" />
                  {url && <a href={url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm underline">Eigene Webseite</a>}
                </li>
              );
            })}
          </ul>
        </div>
      );
    case "ad": {
      const url = safeUrl(s(b, "url"));
      const img = <img src={imageUrl(s(b, "image"))} alt={title || "Werbung"} loading="lazy" className="max-h-72 w-full rounded-xl object-contain" />;
      return <div className="mx-auto max-w-3xl"><p className="mb-1 text-xs opacity-75">Anzeige</p>{url ? <a href={url} target="_blank" rel="noopener noreferrer sponsored" className="block">{img}</a> : img}</div>;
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
  if (b.type === "live" && !youtubeId(s(b, "url")) && !liveDates(list(b, "dates"), berlinNow()).next.length && !liveDates(list(b, "dates"), berlinNow()).current) return "Es fehlt noch ein Termin oder ein Video";
  if (b.type === "team" && !shown(b).length) return list(b, "items").length ? "Noch keine Person mit Name und Einwilligung" : "Es fehlt noch eine Person";
  if (b.type === "ad" && !s(b, "image")) return "Es fehlt noch das Werbebild";
  if (b.type === "social" && !socialLinks(d).length) return "Unter „Social Media“ ist noch kein Kanal eingetragen";
  if ((b.type === "gallery" || b.type === "logos") && !list(b, "items").some((i) => i.image)) return "Es fehlt noch ein Bild";
  if (b.type === "faq" && !list(b, "items").some((i) => i.title)) return "Es fehlt noch eine Frage";
  if (b.type === "cards" && !list(b, "items").some((i) => i.title || i.text || i.image)) return "Es fehlt noch eine Kachel";
  if (["text", "cta", "imageText", "hero"].includes(b.type) && !s(b, "title") && !s(b, "text") && !s(b, "image")) return "Noch ohne Inhalt";
  return null;
}

/** Hinweis im Editor: Baustein ist leer oder etwas darin wird nicht angezeigt. */
export function blockHint(b: Block, d: Design): string | null {
  const empty = emptyReason(b, d);
  if (empty) return empty;
  if (b.type === "team" && shown(b).length < list(b, "items").length) return "Eine Person ist nicht zu sehen: Name oder Einwilligung fehlt";
  if (b.type === "live") {
    const { current } = liveDates(list(b, "dates"), berlinNow());
    if (current && !youtubeId(current.url) && !youtubeChannel(s(b, "channel"))) return "Für den laufenden Termin fehlt der YouTube-Link oder die Kanal-ID";
  }
  const dead = list(b, "buttons").find((x) => x.label.trim() && !safeUrl(x.url));
  return dead ? `Der Knopf „${dead.label.trim()}“ hat noch kein Ziel und wird nicht angezeigt` : null;
}

export function Blocks({ blocks, d, packages = [] }: { blocks: Block[]; d: Design; packages?: SitePackage[] }) {
  return blocks.filter((b) => !b.hidden && !emptyReason(b, d) && (b.type !== "packages" || packages.length)).map((b) =>
    b.type === "hero" ? (
      <div key={b.id} id={b.id} data-block={b.id}><Hero b={b} /></div>
    ) : (
      <section key={b.id} id={b.id} data-block={b.id} className={`scroll-mt-4 px-4 py-10 ${b.tone === "abgesetzt" ? "bg-neutral-800/50" : ""}`} style={b.tone === "akzent" ? { background: "var(--ff-accent)", color: "var(--ff-on-accent)" } : undefined}>
        <div className="mx-auto max-w-5xl"><Inner b={b} d={d} packages={packages} /></div>
      </section>
    ),
  );
}
