"use client";

import { Suspense, useEffect, useId, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { locate, type NavGroup } from "@/lib/nav";

export type Badge = { n: number; title: string; warn?: boolean };
type Props = { main: NavGroup[]; settings: NavGroup[]; badges: Record<string, Badge>; canCreate: boolean };

const WINDOW = "ff-einstellungen";
const STORE = "ff-menue-offen";

const Count = ({ b }: { b: Badge }) => <span title={b.title} className={`rounded-full px-1.5 text-[10px] font-bold ${b.warn ? "bg-red-600 text-white" : "bg-amber-500 text-black"}`}>{b.n}</span>;

/** Öffnet die Einstellungen in einem eigenen Fenster; ein bereits offenes wird nur nach vorne geholt. */
let settingsWindow: Window | null = null;
function openSettings(e: React.MouseEvent<HTMLAnchorElement>) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || !window.matchMedia("(min-width: 1024px)").matches) return;
  if (!settingsWindow || settingsWindow.closed) settingsWindow = window.open(e.currentTarget.href, WINDOW, "popup,width=1280,height=860");
  if (!settingsWindow) return; // Fenster blockiert: der Link öffnet einen Tab
  e.preventDefault();
  settingsWindow.focus();
}

const noSubscribe = () => () => {};

function Menu({ main, settings, badges, canCreate }: Props) {
  const uid = useId(); // das Menü steht zweimal auf der Seite (Handy und Desktop)
  const path = usePathname();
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

  // Ohne eigene Wahl: aktuelle Gruppe offen, dazu Aufträge bzw. in den Einstellungen alles Kurze
  const isOpen = (g: NavGroup) => open[g.id] ?? (g.id === here.group || g.id === "auftraege" || (here.settings && g.id !== "buchung"));
  const toggle = (g: NavGroup) => {
    const next = { ...open, [g.id]: !isOpen(g) };
    setOpen(next);
    try {
      localStorage.setItem(STORE, JSON.stringify(next));
    } catch {}
  };

  const pending = settings.flatMap((g) => g.items).map((i) => badges[i.href]).find(Boolean);
  return (
    <nav className="text-sm" aria-label={here.settings ? "Einstellungen" : "Hauptmenü"}>
      {here.settings ? (
        <div className="mb-3 px-3">
          <div className="mb-1 font-semibold text-amber-400">⚙ Einstellungen</div>
          {own ? <button type="button" onClick={() => window.close()} className="text-neutral-300 hover:text-white">✕ Fenster schließen</button> : <Link href="/backoffice" className="text-neutral-300 hover:text-white">← Zum Hauptmenü</Link>}
        </div>
      ) : (
        canCreate && <Link href="/backoffice/schnellanfrage" className="btn-primary mx-1 mb-3 block !px-3 !py-2 text-center text-sm">+ Neue Anfrage</Link>
      )}
      <div className="space-y-1">
        {nav.map((g) => {
          const o = isOpen(g);
          const hidden = o ? [] : g.items.map((i) => badges[i.href]).filter(Boolean);
          return (
            <div key={g.id}>
              <button type="button" onClick={() => toggle(g)} aria-expanded={o} aria-controls={`${uid}-${g.id}`} className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-left font-semibold hover:bg-neutral-800 ${g.id === here.group ? "text-white" : "text-neutral-300"}`}>
                <span className="flex-1">{g.title}</span>
                {hidden.length > 0 && <Count b={{ n: hidden.reduce((n, b) => n + b.n, 0), title: hidden.map((b) => `${b.n} ${b.title}`).join(", "), warn: hidden.some((b) => b.warn) }} />}
                <span aria-hidden className={`text-neutral-500 transition-transform ${o ? "rotate-90" : ""}`}>›</span>
              </button>
              <div id={`${uid}-${g.id}`} hidden={!o} className="mb-2 ml-3 border-l border-neutral-800 pl-1">
                {g.items.map((i) => {
                  const active = i.href === here.href;
                  return (
                    <Link key={i.href} href={i.href} aria-current={active ? "page" : undefined} className={`flex items-center justify-between gap-2 rounded-md px-3 py-1.5 ${active ? "bg-amber-500/15 font-medium text-amber-300" : "text-neutral-300 hover:bg-neutral-800 hover:text-white"}`}>
                      {i.label}
                      {badges[i.href] && <Count b={badges[i.href]} />}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {!here.settings && settings.length > 0 && (
        <a href={settings[0].items[0].href} target={WINDOW} onClick={openSettings} className="mt-3 flex items-center gap-2 border-t border-neutral-800 px-3 pt-3 pb-1 font-semibold text-neutral-300 hover:text-white" title="Öffnet ein eigenes Fenster">
          <span className="flex-1">⚙ Einstellungen</span>
          {pending && <Count b={pending} />}
          <span aria-hidden className="text-neutral-500">↗</span>
        </a>
      )}
    </nav>
  );
}

export function Sidebar(props: Props) {
  return <Suspense fallback={null}><Menu {...props} /></Suspense>;
}
