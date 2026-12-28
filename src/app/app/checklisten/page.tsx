import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { isBackoffice } from "@/lib/access";
import { activeChecklists } from "@/lib/checklists";
import { fmtDay } from "@/lib/labels";
import { ChecklistCards } from "../ChecklistCards";
import { Empty, H } from "../ui";
import { allChecklistJobs, myChecklistJobs } from "./data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Checklisten" };

type Job = Awaited<ReturnType<typeof myChecklistJobs>>[number];

function JobLists({ b, userId }: { b: Job; userId: string }) {
  return (
    <section>
      <Link href={`/app/projekt/${b.id}`} className="mb-2 mt-5 flex items-baseline justify-between gap-3 px-4">
        <span className="font-semibold">{b.eventName}</span>
        <span className="shrink-0 text-sm text-neutral-400">{fmtDay(b.days[0].date)} ›</span>
      </Link>
      <ChecklistCards lists={activeChecklists(b.checklists, b.staff)} userId={userId} />
    </section>
  );
}

export default async function ChecklistenPage({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const user = await requireUser();
  const { job } = await searchParams;
  const mine = await myChecklistJobs(user.id);
  const others = isBackoffice(user) ? (await allChecklistJobs()).filter((b) => !mine.some((m) => m.id === b.id)) : [];
  const one = [...mine, ...others].find((b) => b.id === job);
  if (one)
    return (
      <div className="pt-4">
        <Link href="/app/checklisten" className="px-4 text-sm text-amber-400">← Alle Checklisten</Link>
        <JobLists b={one} userId={user.id} />
      </div>
    );
  return (
    <div>
      <div className="px-4 pt-4">
        <h1 className="text-2xl font-bold">Checklisten</h1>
        <p className="mt-1 text-sm text-neutral-400">Liste antippen, Punkte abhaken. Das Büro und dein Team sehen den Stand sofort.</p>
      </div>
      {mine.map((b) => <JobLists key={b.id} b={b} userId={user.id} />)}
      {mine.length === 0 && <div className="mt-6"><Empty>Du hast gerade keinen zugesagten Job. Sobald du zusagst, stehen hier deine Checklisten.</Empty></div>}
      {others.length > 0 && (
        <>
          <H>Alle anderen Aufträge</H>
          <p className="-mt-2 px-4 text-xs text-neutral-500">Nur mit Backoffice-Zugang sichtbar.</p>
          {others.map((b) => <JobLists key={b.id} b={b} userId={user.id} />)}
        </>
      )}
    </div>
  );
}
