import { EventEditor } from "@/components/calendar/EventEditor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Termin" };

export default async function TerminPage({ searchParams }: { searchParams: Promise<{ id?: string; tag?: string; hinweis?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="mx-4 mt-4">
      {sp.hinweis === "eingereicht" && <p className="mb-3 rounded-lg border border-sky-600 bg-sky-950/60 px-3 py-2 text-sm text-sky-100">Dein Termin wurde zur Genehmigung eingereicht. Ein Admin gibt ihn frei.</p>}
      <EventEditor base="/app" id={sp.id} date={sp.tag} />
    </div>
  );
}
