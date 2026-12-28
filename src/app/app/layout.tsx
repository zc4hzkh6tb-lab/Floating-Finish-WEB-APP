import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { unreadByChannel } from "@/lib/chat";

export const metadata = { title: { default: "Team-App", template: "%s · Team-App" } };

const tabs = [
  ["/app", "Start"],
  ["/app/chat", "Chats"],
  ["/app/kalender", "Kalender"],
  ["/app/checklisten", "Checklisten"],
  ["/app/team", "Team"],
  ["/app/profil", "Profil"],
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const unread = [...(await unreadByChannel(user)).values()].reduce((a, b) => a + b, 0);
  return (
    <div className="mx-auto min-h-[calc(100vh-57px)] max-w-xl pb-24">
      <div className="flex items-center justify-between px-4 pt-4 text-sm text-neutral-400">
        <span>Hallo {user.name.split(" ")[0]}</span>
        {user.role !== "TEAM" && <Link href="/backoffice" className="text-amber-400">Zum Backoffice</Link>}
      </div>
      {children}
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-neutral-800 bg-neutral-950/95 backdrop-blur" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="mx-auto flex max-w-xl justify-between px-1">
          {tabs.map(([href, label]) => (
            <Link key={href} href={href} className="relative grow px-1 py-3 text-center text-xs text-neutral-300 min-[430px]:text-sm hover:text-amber-400">
              {label}
              {href === "/app/chat" && unread > 0 && <span className="absolute right-0 top-1 rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white">{unread}</span>}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
