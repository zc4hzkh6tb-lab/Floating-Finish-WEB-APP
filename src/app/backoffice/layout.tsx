import { requireBackoffice } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { permsOf } from "@/lib/gate";
import { cleanFavorites, MAIN_NAV, SETTINGS_NAV, visibleNav } from "@/lib/nav";
import { ROLE_KIND } from "@/lib/perms";
import { AccessFrame } from "./AccessFrame";
import { Suspense } from "react";
import { FavoritesProvider } from "./Favorites";
import { MobileBar } from "./MobileBar";
import { SectionTabs } from "./SectionTabs";
import { Sidebar, type Badge, type MenuProps } from "./Sidebar";
import { dueMaintenanceCount } from "@/lib/maintenance";
import { stockOverview } from "@/lib/stock";
import { dueTaskCount } from "@/lib/tasks";

export default async function BackofficeLayout({ children }: { children: React.ReactNode }) {
  const user = await requireBackoffice();
  const admin = user.role === "ADMIN";
  const [perms, pending, accessRole, due, stock, damages, tasks, purchases, adsNew] = await Promise.all([
    permsOf(user),
    admin ? prisma.changeRequest.count({ where: { status: "OFFEN" } }) : 0,
    user.accessRoleId ? prisma.accessRole.findUnique({ where: { id: user.accessRoleId }, select: { name: true } }) : null,
    dueMaintenanceCount(),
    stockOverview(),
    prisma.damageReport.count({ where: { status: "OFFEN" } }),
    dueTaskCount(user.id),
    prisma.purchaseInvoice.count({ where: { status: "PRUEFEN" } }),
    prisma.adInquiry.count({ where: { status: "NEU" } }),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const short = [...stock.shortages.values()].filter((l) => l.some((x) => x.date >= today)).length;
  const badges: Record<string, Badge> = {};
  const badge = (href: string, n: number, title: string, warn = false) => { if (n > 0) badges[`/backoffice${href}`] = { n, title, warn }; };
  badge("/dispo", short, "Jobs mit Materialengpass (ab heute)", true);
  badge("/aufgaben", tasks, "Wiedervorlagen heute fällig oder überfällig");
  badge("/inventar/schaeden", damages, "offene Schadensmeldungen", true);
  badge("/inventar/pruefungen", due, "Prüfungen fällig in den nächsten 7 Tagen oder überfällig", true);
  badge("/eingangsrechnungen", purchases, "Eingangsrechnungen zu prüfen");
  badge("/nutzer?tab=genehmigungen", pending, "offene Genehmigungen");
  if (adsNew) badges["/werbetool"] = { n: adsNew, title: "neue Werbeanfragen" };
  const menu: MenuProps = { main: visibleNav(MAIN_NAV, perms, admin), settings: visibleNav(SETTINGS_NAV, perms, admin), badges, canCreate: perms.jobs === "EDIT" || perms.jobs === "REQUEST", perms, admin };
  const who = `${user.name} · ${accessRole?.name ?? ROLE_KIND[user.role]}`;
  return (
    <FavoritesProvider initial={cleanFavorites(user.favorites)}>
      <div className="ff-bo lg:flex">
        <aside className="hidden border-r border-neutral-800 bg-neutral-900/50 lg:sticky lg:top-0 lg:block lg:h-screen lg:w-60 lg:shrink-0 lg:overflow-y-auto print:!hidden">
          <div className="flex items-start justify-between gap-2 px-4 py-3">
            <div>
              <div className="font-semibold">Backoffice</div>
              <div className="text-xs text-neutral-500">{who}</div>
            </div>
            <form action="/logout" method="post">
              <button className="rounded-md py-1 text-xs text-neutral-400 hover:text-white">Abmelden</button>
            </form>
          </div>
          <div className="px-2 pb-6"><Sidebar {...menu} /></div>
        </aside>
        <div className="min-w-0 flex-1 pb-[calc(3.5rem+env(safe-area-inset-bottom))] lg:pb-0 print:pb-0">
          <Suspense fallback={null}><SectionTabs nav={[...menu.main, ...menu.settings]} /></Suspense>
          <AccessFrame perms={perms}>{children}</AccessFrame>
        </div>
        <MobileBar {...menu} who={who} />
      </div>
    </FavoritesProvider>
  );
}
