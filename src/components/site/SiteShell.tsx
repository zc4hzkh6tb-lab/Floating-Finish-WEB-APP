import Link from "next/link";
import { imageUrl, links, menuLinks, socialLinks, themeVars, type Design } from "@/lib/design";
import { SOCIAL_PATHS } from "./socialPaths";

/* eslint-disable @next/next/no-img-element -- Bilder kommen fertig verkleinert aus der Datenbank */

export function SocialIcons({ d, big }: { d: Design; big?: boolean }) {
  const list = socialLinks(d);
  if (!list.length) return null;
  return (
    <ul className={`flex flex-wrap items-center ${big ? "justify-center gap-3" : "gap-1"}`}>
      {list.map((s) => (
        <li key={s.key}>
          <a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={big ? undefined : s.label} title={s.label} className={big ? "flex items-center gap-3 rounded-lg border border-current/30 px-4 py-2.5 font-medium transition hover:border-current" : "flex size-9 items-center justify-center rounded-lg text-neutral-400 transition hover:text-amber-400"}>
            <svg viewBox="0 0 24 24" aria-hidden className="size-5 shrink-0" fill="currentColor"><path d={SOCIAL_PATHS[s.key]} /></svg>
            {big && s.label}
          </a>
        </li>
      ))}
    </ul>
  );
}

const LOGO_H = { klein: "h-7", mittel: "h-10", gross: "h-16" };

function Brand({ d }: { d: Design }) {
  if (d.logo) return <img src={imageUrl(d.logo)} alt={d.logoText || "Floating Finish"} className={`${LOGO_H[d.logoSize]} w-auto max-w-[60vw] object-contain`} />;
  if (d.logoText) return <>{d.logoText}</>;
  return <>Floating<span className="text-amber-400">Finish</span></>;
}

/** Rahmen aller Kundenseiten: Farben, Schrift, Kopf mit Logo und Menü, Fußzeile mit Social Media und Pflichtlinks. */
export function SiteShell({ d, background, children }: { d: Design; background?: string; children: React.ReactNode }) {
  const menu = menuLinks(d);
  const foot = links(d.footerLinks);
  return (
    <div className="ff-site flex min-h-screen flex-col" style={themeVars(d, background)} data-font={d.font}>
      {d.backgroundImage && (
        <div aria-hidden className="pointer-events-none fixed inset-0 z-0 print:hidden">
          <img src={imageUrl(d.backgroundImage)} alt="" className="h-full w-full object-cover" />
          <div className="absolute inset-0" style={{ background: "var(--ff-bg)", opacity: Number(d.backgroundCover) / 100 }} />
        </div>
      )}
      <header className="relative z-10 border-b border-neutral-800 px-4 print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4">
          <Link href="/" className="font-bold tracking-tight"><Brand d={d} /></Link>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {menu.length > 0 && <nav className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-neutral-300">{menu.map((l, i) => <a key={i} href={l.url} className={menu.length > 1 && l.url === "/buchen" ? "btn-primary !px-3 !py-1" : "py-1 hover:text-amber-400"}>{l.label}</a>)}</nav>}
            {d.socialInHeader && <SocialIcons d={d} />}
          </div>
        </div>
      </header>
      <div className="relative z-[1] flex-1">{children}</div>
      <footer className="relative z-[1] mt-12 border-t border-neutral-800 px-4 print:hidden">
        <div className="mx-auto max-w-5xl space-y-4 py-8 text-sm text-neutral-400">
          <div className="flex flex-wrap items-start justify-between gap-6">
            {d.footerText && <p className="max-w-md whitespace-pre-line">{d.footerText}</p>}
            <SocialIcons d={d} />
          </div>
          <div className="flex flex-wrap justify-between gap-x-6 gap-y-2 text-xs">
            <nav className="flex flex-wrap gap-4">{foot.map((l, i) => <a key={i} href={l.url} className="hover:text-amber-400">{l.label}</a>)}</nav>
            <nav aria-label="Für das Team" className="flex gap-4 text-neutral-500"><a href="/app" className="hover:text-amber-400">Team-App</a><a href="/backoffice" className="hover:text-amber-400">Backoffice</a></nav>
          </div>
        </div>
      </footer>
    </div>
  );
}
