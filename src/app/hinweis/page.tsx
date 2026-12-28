import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { safeNext } from "@/lib/notice";
import { loadNotice, noticeDue } from "@/lib/noticeDb";
import { confirmNotice } from "./actions";
import { NoticeView } from "./NoticeView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Hinweis" };

/** Fenster vor der Team-App. Liegt außerhalb von /app, damit die Prüfung dort nicht auf sich selbst umleitet. */
export default async function NoticePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await requireUser();
  const next = safeNext((await searchParams).next);
  if (!(await noticeDue(user))) redirect(next);
  const { notice, content, version } = await loadNotice();
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-neutral-950">
      <div className="flex min-h-full flex-col items-center justify-center px-4 py-6">
        <form action={confirmNotice} className="flex w-full justify-center">
          <NoticeView content={content} button={notice.button}>
            <input type="hidden" name="next" value={next} />
            <input type="hidden" name="version" value={version} />
          </NoticeView>
        </form>
        <form action="/logout" method="post" className="mt-4"><button className="text-sm text-neutral-400 underline">Abmelden</button></form>
      </div>
    </div>
  );
}
