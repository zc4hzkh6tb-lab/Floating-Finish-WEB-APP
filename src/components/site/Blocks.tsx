import { berlinNow, blockList as list, blockText as s, BLOCKS, emptyReason, imageUrl, links, liveDates, safeUrl, shownPeople, youtubeChannel, youtubeId, type Block, type Design, type Item } from "@/lib/design";
import { ControlRoom, Icon, TrackScene } from "./Scene";
import { SocialIcons } from "./SiteShell";
import { Video } from "./Video";

/* eslint-disable @next/next/no-img-element -- Bilder kommen fertig verkleinert aus der Datenbank */

/** Pakete aus den Stammdaten, damit Texte und Preise nur an einer Stelle gepflegt werden. */
export type SitePackage = { code: string; name: string; description: string | null; priceCategory: string };

const day = (v: string) => new Date(`${v}:00Z`).toLocaleString("de-DE", { timeZone: "UTC", weekday: "short", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const privacyUrl = (d: Design) => links(d.footerLinks).find((l) => /datenschutz/i.test(l.label))?.url;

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
  const scene = !image && s(b, "motif") === "bahn";
  const poster = s(b, "look") === "plakat";
  const height = { klein: "min-h-[240px] py-10", mittel: "min-h-[380px] py-14", gross: "min-h-[70vh] py-16" }[s(b, "height")] ?? "min-h-[70vh] py-16";
  const onDark = !!image || scene;
  // Mit Motiv steht der Text links neben dem Traktor, auf dem Handy darüber
  return (
    <section className={`relative flex overflow-hidden px-4 ${scene ? "items-start pb-72 pt-12 sm:pb-[25rem] lg:min-h-[640px] lg:items-center lg:py-16 2xl:min-h-[780px]" : `items-center justify-center text-center ${height}`}`} style={onDark ? { color: "#fff", textShadow: "0 1px 12px rgb(0 0 0 / .5)", background: "#0a0a0a" } : undefined}>
      {image && (
        <>
          <img src={imageUrl(image)} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div aria-hidden className="absolute inset-0 bg-[#000]" style={{ opacity: Number(s(b, "shade")) / 100 }} />
        </>
      )}
      {scene && (
        <>
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-[340px] sm:h-[420px] lg:h-full 2xl:left-[16%]">
            <TrackScene id={b.id} />
            <div className="absolute inset-x-0 top-0 h-24 lg:hidden" style={{ background: "linear-gradient(#0a0a0a, transparent)" }} />
            <div className="absolute inset-0 hidden lg:block" style={{ background: "linear-gradient(90deg, #0a0a0a 4%, rgb(10 10 10 / .9) 20%, rgb(10 10 10 / .55) 42%, transparent 62%)" }} />
          </div>
        </>
      )}
      <div className={scene ? "relative mx-auto w-full max-w-5xl" : "relative max-w-3xl"}>
        <div className={scene ? "max-w-md 2xl:max-w-xl" : ""}>
          {s(b, "kicker") && <p className={`text-sm uppercase tracking-widest ${onDark && !scene ? "" : "text-amber-400"}`}>{s(b, "kicker")}</p>}
          {s(b, "title") && <h1 className={`mt-4 font-bold ${poster ? "text-6xl leading-[.95] sm:text-7xl 2xl:text-8xl" : "text-4xl sm:text-5xl"}`}>{s(b, "title")}</h1>}
          <Text t={s(b, "text")} className={`mt-6 text-lg ${onDark ? "" : "text-neutral-400"}`} />
          <div className="mt-8" style={onDark ? { textShadow: "none" } : undefined}><Buttons items={list(b, "buttons")} center={!scene} big={s(b, "big") === "ja"} /></div>
        </div>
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
        <div className={`grid items-center gap-8 ${s(b, "image") || s(b, "motif") ? "md:grid-cols-2" : ""}`}>
          {s(b, "image") && <img src={imageUrl(s(b, "image"))} alt="" loading="lazy" className={`w-full rounded-xl object-cover ${s(b, "side") === "rechts" ? "md:order-2" : ""}`} />}
          {!s(b, "image") && s(b, "motif") === "regie" && <div className={s(b, "side") === "rechts" ? "md:order-2" : ""}><ControlRoom id={b.id} /></div>}
          <div className="space-y-4"><Title t={title} /><Text t={text} className={soft} /><Buttons items={list(b, "buttons")} onAccent={accent} /></div>
        </div>
      );
    case "cards": {
      const items = list(b, "items");
      return (
        <div className="space-y-6">
          <div className="max-w-3xl space-y-3"><Title t={title} /><Text t={text} className={soft} /></div>
          <div className={`grid gap-4 sm:grid-cols-2 ${items.length === 2 || items.length === 4 ? "" : "lg:grid-cols-3"}`}>
            {items.map((i, n) => {
              const url = safeUrl(i.url);
              const inner = <>{i.image && <img src={imageUrl(i.image)} alt="" loading="lazy" className="aspect-video w-full object-cover" />}<div className="space-y-2 p-5">{s(b, "steps") === "ja" ? <span aria-hidden className="block text-4xl font-bold text-amber-400" style={{ fontFamily: '"Barlow Condensed", sans-serif' }}>{n + 1}</span> : !i.image && i.icon && <Icon name={i.icon} />}{i.title && <h3 className="text-lg font-semibold">{i.title}</h3>}<Text t={i.text} className="text-sm text-neutral-400" /></div></>;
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
            {shownPeople(b).map((i, n) => {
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

/** Hinweis im Editor: Baustein ist leer oder etwas darin wird nicht angezeigt. */
export function blockHint(b: Block, d: Design): string | null {
  const empty = emptyReason(b, d);
  if (empty) return empty;
  if (b.type === "team" && shownPeople(b).length < list(b, "items").length) return "Eine Person ist nicht zu sehen: Name oder Einwilligung fehlt";
  if (b.type === "live") {
    const { current } = liveDates(list(b, "dates"), berlinNow());
    if (current && !youtubeId(current.url) && !youtubeChannel(s(b, "channel"))) return "Für den laufenden Termin fehlt der YouTube-Link oder die Kanal-ID";
  }
  const dead = list(b, "buttons").find((x) => x.label.trim() && !safeUrl(x.url));
  return dead ? `Der Knopf „${dead.label.trim()}“ hat noch kein Ziel und wird nicht angezeigt` : null;
}

/** Nur in der Vorschau: zeigt, wo noch etwas von euch fehlt. Besucher sehen diese Abschnitte nicht. */
function Missing({ b, reason }: { b: Block; reason: string }) {
  return (
    <div className="rounded-xl border-2 border-dashed border-current/40 p-6 text-center">
      <p className="font-semibold">{s(b, "title") || BLOCKS[b.type].label}</p>
      <p className="mt-1 text-sm opacity-80">{reason}. Besucher sehen diesen Abschnitt erst, wenn das ergänzt ist.</p>
    </div>
  );
}

export function Blocks({ blocks, d, packages = [], preview }: { blocks: Block[]; d: Design; packages?: SitePackage[]; preview?: boolean }) {
  const list = blocks.filter((b) => !b.hidden && (preview || !emptyReason(b, d)) && (b.type !== "packages" || packages.length)).map((b) => {
    const missing = emptyReason(b, d);
    return b.type === "hero" && !missing ? (
      <div key={b.id} id={b.id} data-block={b.id}><Hero b={b} /></div>
    ) : (
      <section key={b.id} id={b.id} data-block={b.id} className={`scroll-mt-4 px-4 py-10 ${b.tone === "abgesetzt" ? "bg-neutral-800/50" : ""}`} style={b.tone === "akzent" ? { background: "var(--ff-accent)", color: "var(--ff-on-accent)" } : undefined}>
        <div className="mx-auto max-w-5xl">{missing ? <Missing b={b} reason={missing} /> : <Inner b={b} d={d} packages={packages} />}</div>
      </section>
    );
  });
  return blocks.some((b) => b.type === "hero" && !b.hidden && s(b, "look") === "plakat") ? <div className="ff-poster">{list}</div> : <>{list}</>;
}
