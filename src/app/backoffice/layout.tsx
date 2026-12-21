import Link from "next/link";
import { requireBackoffice } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { permsOf } from "@/lib/gate";
import { areaForPath, ROLE_KIND, type Perms } from "@/lib/perms";
import { AccessFrame } from "./AccessFrame";
import { dueMaintenanceCount } from "@/lib/maintenance";
import { stockOverview } from "@/lib/stock";
import { dueTaskCount } from "@/lib/tasks";

type Item = [href: string, label: string];
const groups: [string, Item[]][] = [
  [
    "Aufträge",
    [
      ["/backoffice", "Alle offenen"],
      ["/backoffice?phase=anfragen", "Anfragen"],
      ["/backoffice?phase=angebote", "Angebote"],
      ["/backoffice?phase=auftraege", "Aufträge"],
      ["/backoffice?phase=archiv", "Archiv"],
      ["/backoffice?phase=controlling", "Controlling"],
      ["/backoffice/aufgaben", "Wiedervorlagen"],
      ["/backoffice/schnellanfrage", "+ Neue Anfrage"],
      ["/backoffice/plaene", "Plan-Vorlagen"],
      ["/backoffice/karte", "Karte"],
      ["/backoffice/termine", "Serientermine"],
    ],
  ],
  ["Kontakte", [["/backoffice/veranstalter", "Veranstalter"], ["/backoffice/daten/locations", "Locations"], ["/backoffice/daten/lieferanten", "Lieferanten"]]],
  ["Lager & Technik", [["/backoffice/dispo", "Dispo"], ["/backoffice/inventar", "Inventar"], ["/backoffice/anlagen", "Anlagen"], ["/backoffice/fahrzeuge", "Fahrzeuge"], ["/backoffice/inventar/pruefungen", "Prüfungen"], ["/backoffice/inventar/schaeden", "Schäden"], ["/backoffice/inventar/kategorien", "Artikelkategorien"]]],
  ["Personal", [["/backoffice/personal", "Personal"], ["/backoffice/personal/planer", "Crew-Planer"], ["/backoffice/personal/honorare", "Honorare"], ["/backoffice/teams", "Kamerateams"], ["/backoffice/daten/positionen", "Positionen"], ["/backoffice/daten/qualifikationen", "Qualifikationen"], ["/backoffice/daten/fuehrerscheine", "Führerscheine"], ["/backoffice/daten/checklisten", "Checklisten-Vorlagen"]]],
  [
    "Buchungstool",
    [
      ["/backoffice/stammdaten/pakete", "Pakete"],
      ["/backoffice/stammdaten/addons", "Add-ons"],
      ["/backoffice/daten/regeln", "Regeln"],
      ["/backoffice/stammdaten/serien", "Serien"],
      ["/backoffice/stammdaten/klassen", "Klassen"],
      ["/backoffice/daten/led-bespielung", "LED-Bespielung"],
      ["/backoffice/stammdaten/led-groessen", "LED-Größen"],
      ["/backoffice/fragen", "Eigene Fragen"],
      ["/backoffice/stammdaten/texte", "Buchungstexte"],
    ],
  ],
  ["Finanzen & Auswertung", [["/backoffice/rechnungen", "Rechnungen & offene Posten"], ["/backoffice/auswertungen", "Auswertungen"]]],
  ["System", [["/backoffice/einstellungen", "Einstellungen"], ["/backoffice/daten/plan-symbole", "Plan-Symbole"], ["/backoffice/plaene/sets", "Symbol-Sets"]]],
];

function Nav({ admin, perms, pending, due, short, damages = 0, tasks = 0 }: { admin: boolean; perms: Perms; pending: number; due: number; short: number; damages?: number; tasks?: number }) {
  const visible = ([href]: Item) => {
    const a = areaForPath(href);
    return a === null || (a === "system" ? admin : perms[a] !== "NONE");
  };
  return (
    <nav className="space-y-4 text-sm">
      {groups.map(([title, items]) => {
        const all = (title === "System" && admin ? [...items, ["/backoffice/nutzer", "Nutzer & Zugänge"] as Item, ["/backoffice/nutzer?tab=genehmigungen", pending ? `Genehmigungen (${pending})` : "Genehmigungen"] as Item] : items).filter(visible);
        if (!all.length) return null;
        return (
          <div key={title}>
            <div className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">{title}</div>
            {all.map(([href, label]) => (
              <Link key={href} href={href} className="flex items-center justify-between rounded-md px-3 py-1.5 text-neutral-300 hover:bg-neutral-800 hover:text-white">
                {label}
                {href === "/backoffice/dispo" && short > 0 && <span className="rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white" title="Jobs mit Materialengpass (ab heute)">⚠ {short}</span>}
                {href === "/backoffice/aufgaben" && tasks > 0 && <span className="rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-black" title="heute fällig oder überfällig">{tasks}</span>}
                {href === "/backoffice/inventar/schaeden" && damages > 0 && <span className="rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white" title="offene Schadensmeldungen">{damages}</span>}
                {href === "/backoffice/inventar/pruefungen" && due > 0 && <span className="rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white" title="fällig in den nächsten 7 Tagen oder überfällig">{due}</span>}
              </Link>
            ))}
          </div>
        );
      })}
    </nav>
  );
}

export default async function BackofficeLayout({ children }: { children: React.ReactNode }) {
  const user = await requireBackoffice();
  const admin = user.role === "ADMIN";
  const [perms, pending, accessRole, due, stock, damages, tasks] = await Promise.all([
    permsOf(user),
    admin ? prisma.changeRequest.count({ where: { status: "OFFEN" } }) : 0,
    user.accessRoleId ? prisma.accessRole.findUnique({ where: { id: user.accessRoleId }, select: { name: true } }) : null,
    dueMaintenanceCount(),
    stockOverview(),
    prisma.damageReport.count({ where: { status: "OFFEN" } }),
    dueTaskCount(user.id),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const short = [...stock.shortages.values()].filter((l) => l.some((x) => x.date >= today)).length;
  return (
    <div className="lg:flex">
      <aside className="print:hidden border-b border-neutral-800 bg-neutral-900/50 lg:sticky lg:top-0 lg:h-screen lg:w-56 lg:shrink-0 lg:overflow-y-auto lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-4 py-3 lg:block">
          <div>
            <div className="font-semibold">Backoffice</div>
            <div className="text-xs text-neutral-500">{user.name} · {accessRole?.name ?? ROLE_KIND[user.role]}</div>
          </div>
          <form action="/logout" method="post" className="lg:mt-2">
            <button className="rounded-md px-0 py-1 text-xs text-neutral-400 hover:text-white">Abmelden</button>
          </form>
        </div>
        <details className="px-2 pb-3 lg:hidden">
          <summary className="cursor-pointer rounded-md px-3 py-1.5 text-sm text-amber-400">Menü</summary>
          <div className="mt-2"><Nav admin={admin} perms={perms} pending={pending} due={perms.material === "NONE" ? 0 : due} short={perms.material === "NONE" ? 0 : short} damages={perms.material === "NONE" ? 0 : damages} tasks={perms.jobs === "NONE" ? 0 : tasks} /></div>
        </details>
        <div className="hidden px-2 pb-6 lg:block"><Nav admin={admin} perms={perms} pending={pending} due={perms.material === "NONE" ? 0 : due} short={perms.material === "NONE" ? 0 : short} damages={perms.material === "NONE" ? 0 : damages} tasks={perms.jobs === "NONE" ? 0 : tasks} /></div>
      </aside>
      <div className="min-w-0 flex-1"><AccessFrame perms={perms}>{children}</AccessFrame></div>
    </div>
  );
}
