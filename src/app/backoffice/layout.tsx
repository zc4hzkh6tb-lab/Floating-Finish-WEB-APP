import { requireBackoffice } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { permsOf } from "@/lib/gate";
import { MAIN_NAV, SETTINGS_NAV, visibleNav } from "@/lib/nav";
import { ROLE_KIND } from "@/lib/perms";
import { AccessFrame } from "./AccessFrame";
import { Sidebar, type Badge } from "./Sidebar";
import { dueMaintenanceCount } from "@/lib/maintenance";
import { stockOverview } from "@/lib/stock";
import { dueTaskCount } from "@/lib/tasks";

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
  const badges: Record<string, Badge> = {};
  const badge = (href: string, n: number, title: string, warn = false) => { if (n > 0) badges[`/backoffice${href}`] = { n, title, warn }; };
  badge("/dispo", short, "Jobs mit Materialengpass (ab heute)", true);
  badge("/aufgaben", tasks, "Wiedervorlagen heute fällig oder überfällig");
  badge("/inventar/schaeden", damages, "offene Schadensmeldungen", true);
  badge("/inventar/pruefungen", due, "Prüfungen fällig in den nächsten 7 Tagen oder überfällig", true);
  badge("/nutzer?tab=genehmigungen", pending, "offene Genehmigungen");
  const sidebar = <Sidebar main={visibleNav(MAIN_NAV, perms, admin)} settings={visibleNav(SETTINGS_NAV, perms, admin)} badges={badges} canCreate={perms.jobs === "EDIT" || perms.jobs === "REQUEST"} />;
  return (
    <div className="lg:flex">
      <aside className="print:hidden border-b border-neutral-800 bg-neutral-900/50 lg:sticky lg:top-0 lg:h-screen lg:w-60 lg:shrink-0 lg:overflow-y-auto lg:border-b-0 lg:border-r">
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
          <div className="mt-2">{sidebar}</div>
        </details>
        <div className="hidden px-2 pb-6 lg:block">{sidebar}</div>
      </aside>
      <div className="min-w-0 flex-1"><AccessFrame perms={perms}>{children}</AccessFrame></div>
    </div>
  );
}
