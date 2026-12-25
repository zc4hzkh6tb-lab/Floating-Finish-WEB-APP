import { requireArea } from "@/lib/gate";
import { EventEditor } from "@/components/calendar/EventEditor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Termin" };

export default async function TerminPage({ searchParams }: { searchParams: Promise<{ id?: string; tag?: string }> }) {
  await requireArea("jobs");
  const sp = await searchParams;
  return <div className="mx-auto max-w-xl px-4 py-8"><EventEditor base="/backoffice" id={sp.id} date={sp.tag} /></div>;
}
