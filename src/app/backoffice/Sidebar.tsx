"use client";

import { Suspense, useEffect, useId, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Perms } from "@/lib/perms";
import { locate, mayOpen, type Favorite, type NavGroup, type NavItem } from "@/lib/nav";
import { useFavorites } from "./Favorites";

export type Badge = { n: number; title: string; warn?: boolean };
export type MenuProps = { main: NavGroup[]; settings: NavGroup[]; badges: Record<string, Badge>; canCreate: boolean; perms: Perms; admin: boolean };

const WINDOW = "ff-einstellungen";
const STORE = "ff-menue-offen";

export const Count = ({ b }: { b: Badge }) => <span title={b.title} className={`rounded-full px-1.5 text-[10px] font-bold ${b.warn ? "bg-red-600 text-white" : "bg-amber-500 text-black"}`}>{b.n}</span>;

/** Hinweiszahlen eines Menüpunkts über alle seine Reiter. */
export const sumBadges = (list: (Badge | undefined)[]): Badge | undefined => {
  const l = list.filter((b): b is Badge => !!b);
  return l.length ? { n: l.reduce((n, b) => n + b.n, 0), title: l.map((b) => `${b.n} ${b.title}`).join(", "), warn: l.some((b) => b.warn) } : undefined;
};

/** Öffnet die Einstellungen am Rechner in einem eigenen Fenster; ein bereits offenes wird nur nach vorne geholt. */
let settingsWindow: Window | null = null;
function openSettings(e: React.MouseEvent<HTMLAnchorElement>, stay: (href: string) => void) {
  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
  if (!window.matchMedia("(min-width: 1024px)").matches) {
    e.preventDefault();
    stay(e.currentTarget.getAttribute("href")!);
    return;
  }
  if (!settingsWindow || settingsWindow.closed) settingsWindow = window.open(e.currentTarget.href, WINDOW, "popup,width=1280,height=860");
  if (!settingsWindow) return; // Fenster blockiert: der Link öffnet einen Tab
  e.preventDefault();
  settingsWindow.focus();
}

const noSubscribe = () => () => {};
const row = (active: boolean) => `flex min-w-0 items-center justify-between gap-2 rounded-md px-3 py-2.5 lg:py-1.5 ${active ? "bg-amber-500/15 font-medium text-amber-300" : "text-neutral-300 hover:bg-neutral-800 hover:text-white"}`;

/** Schnellzugriff: eigene Seiten ganz oben im Menü, mit Reihenfolge und Entfernen. */
function FavoriteList({ allowed, current, badges }: { allowed: (f: Favorite) => boolean; current: string; badges: Record<string, Badge> }) {
  const { list, failed, save } = useFavorites();
  const [edit, setEdit] = useState(false);
  const shown = list.filter(allowed);
  const move = (f: Favorite) => {
    const k = shown.indexOf(f);
    if (k < 1) return;
    const next = list.filter((x) => x !== f);
    next.splice(next.indexOf(shown[k - 1]), 0, f);
    save(next);
  };
  return (
    <section aria-label="Schnellzugriff" className="mb-3 rounded-lg border border-neutral-800 bg-neutral-900/60 p-1">
      <div className="flex items-center justify-between px-3 py-1">
        <span className="text-xs font-semibold text-amber-400">★ Schnellzugriff</span>
        {shown.length > 0 && <button type="button" onClick={() => setEdit(!edit)} className="ff-tap text-xs text-neutral-400 hover:text-white">{edit ? "fertig" : "ändern"}</button>}
      </div>
      {failed && <p role="alert" className="px-3 pb-1 text-xs text-red-300">Das konnte nicht gespeichert werden. Bitte noch einmal versuchen.</p>}
      {shown.length === 0 && <p className="px-3 pb-2 text-xs text-neutral-500">Tippe auf einer Seite auf den Stern ☆ neben dem Titel, dann steht sie hier.</p>}
      {shown.map((f, k) => edit ? (
        <div key={f.href} className="flex items-center gap-1 pl-3">
          <span className="min-w-0 flex-1 truncate py-1.5">{f.label}</span>
          <button type="button" onClick={() => move(f)} disabled={k === 0} aria-label={`${f.label} nach oben`} title="Nach oben" className="ff-tap size-8 rounded-md text-neutral-400 hover:bg-neutral-800 disabled:opacity-20">↑</button>
          <button type="button" onClick={() => save(list.filter((x) => x !== f))} aria-label={`${f.label} entfernen`} title="Entfernen" className="ff-tap size-8 rounded-md text-red-400 hover:bg-neutral-800">✕</button>
        </div>
      ) : (
        <Link key={f.href} href={f.href} aria-current={f.href === current ? "page" : undefined} className={row(f.href === current)}>
          <span className="truncate">{f.label}</span>
          {badges[f.href] && <Count b={badges[f.href]} />}
        </Link>
      ))}
    </section>
  );
}

function Menu({ main, settings, badges, canCreate, perms, admin }: MenuProps) {
  const uid = useId(); // das Menü steht zweimal auf der Seite (Handy und Desktop)
  const path = usePathname();
  const router = useRouter();
  const here = locate(path, useSearchParams());
  const nav = here.settings ? settings : main;
  // eigenes Einstellungsfenster? (auf dem Server und beim ersten Zeichnen: nein)
  const own = useSyncExternalStore(noSubscribe, () => window.name === WINDOW, () => false);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      setOpen(JSON.parse(localStorage.getItem(STORE) ?? "{}"));
    } catch {}
  }, []);

  // Ohne eigene Wahl ist alles offen, das Menü ist kurz genug
  const isOpen = (g: NavGroup) => open[g.id] ?? true;
  const toggle = (g: NavGroup) => {
    const next = { ...open, [g.id]: !isOpen(g) };
    setOpen(next);
    try {
      localStorage.setItem(STORE, JSON.stringify(next));
    } catch {}
  };

  const itemBadge = (i: NavItem) => sumBadges(i.tabs.map((t) => badges[t.href]));
  const isActive = (i: NavItem) => i.label === here.item?.label;
  const pending = sumBadges(settings.flatMap((g) => g.items).map(itemBadge));
  const link = (i: NavItem, strong = false) => {
    const b = itemBadge(i);
    return (
      <Link key={i.href} href={i.href} aria-current={isActive(i) ? "page" : undefined} className={`${row(isActive(i))} ${strong ? "font-semibold lg:!py-2" : ""}`}>
        {i.label}
        {b && <Count b={b} />}
      </Link>
    );
  };
  return (
    <nav className="text-base lg:text-sm" aria-label={here.settings ? "Einstellungen" : "Hauptmenü"}>
      {here.settings ? (
        <div className="mb-3 px-3">
          <div className="mb-1 font-semibold text-amber-400">⚙ Einstellungen</div>
          {own ? <button type="button" onClick={() => window.close()} className="text-neutral-300 hover:text-white">✕ Fenster schließen</button> : <Link href="/backoffice" className="text-neutral-300 hover:text-white">← Zum Hauptmenü</Link>}
        </div>
      ) : (
        <>
          {canCreate && <Link href="/backoffice/schnellanfrage" className="btn-primary mb-3 block w-full !px-3 !py-2 text-center text-sm">+ Neue Anfrage</Link>}
          <FavoriteList allowed={(f) => mayOpen(f.href, perms, admin)} current={here.exact && here.tab ? here.tab.href : path} badges={badges} />
        </>
      )}
      <div className="space-y-1">
        {nav.map((g) => {
          if (g.items.length === 1 && g.title === g.items[0].label) return link(g.items[0], true);
          const o = isOpen(g);
          const hidden = o ? undefined : sumBadges(g.items.map(itemBadge));
          return (
            <div key={g.id}>
              <button type="button" onClick={() => toggle(g)} aria-expanded={o} aria-controls={`${uid}-${g.id}`} className={`flex w-full items-center gap-2 rounded-md px-3 py-2.5 text-left font-semibold hover:bg-neutral-800 lg:py-2 ${g.id === here.group ? "text-white" : "text-neutral-300"}`}>
                <span className="flex-1">{g.title}</span>
                {hidden && <Count b={hidden} />}
                <span aria-hidden className={`text-neutral-500 transition-transform ${o ? "rotate-90" : ""}`}>›</span>
              </button>
              <div id={`${uid}-${g.id}`} hidden={!o} className="mb-2 ml-3 border-l border-neutral-800 pl-1">
                {g.items.map((i) => link(i))}
              </div>
            </div>
          );
        })}
      </div>
      {!here.settings && settings.length > 0 && (
        <a href={settings[0].items[0].href} target={WINDOW} onClick={(e) => openSettings(e, router.push)} className="mt-3 flex items-center gap-2 border-t border-neutral-800 px-3 pt-3 pb-1 font-semibold text-neutral-300 hover:text-white">
          <span className="flex-1">⚙ Einstellungen</span>
          {pending && <Count b={pending} />}
          <span aria-hidden className="hidden text-neutral-500 lg:inline" title="Öffnet ein eigenes Fenster">↗</span>
        </a>
      )}
    </nav>
  );
}

export function Sidebar(props: MenuProps) {
  return <Suspense fallback={null}><Menu {...props} /></Suspense>;
}
