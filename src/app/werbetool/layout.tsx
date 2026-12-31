import Link from "next/link";
import { AccessFrame } from "@/app/backoffice/AccessFrame";
import { prisma } from "@/lib/db";
import { requireArea } from "@/lib/gate";
import { ToolNav } from "./ToolNav";

export const metadata = { title: "Werbungstool" };

/** Eigene Verwaltung für Werbung, getrennt vom Backoffice. Anmeldung und Rechte sind dieselben. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  const { perms } = await requireArea("werbung");
  const fresh = await prisma.adInquiry.count({ where: { status: "NEU" } });
  return (
    <div className="ff-bo min-h-screen">
      <div className="border-b border-neutral-800 bg-neutral-900/50 print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 pt-4 pb-1">
          <Link href="/werbetool" className="text-lg font-bold">Werbungstool</Link>
          <div className="flex gap-4 text-sm text-neutral-400">
            <a href="/werbung" target="_blank" className="py-1 hover:text-white">Werbeseite ansehen ↗</a>
            <Link href="/backoffice" className="py-1 hover:text-white">Zum Backoffice</Link>
          </div>
        </div>
        <ToolNav fresh={fresh} />
      </div>
      <AccessFrame perms={perms}>{children}</AccessFrame>
    </div>
  );
}
