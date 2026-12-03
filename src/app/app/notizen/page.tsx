import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { deleteNote, saveNote } from "../team-actions";
import { Box, Empty, H } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Notizen" };

export default async function NotesPage() {
  const user = await requireUser();
  const [notes, jobs] = await Promise.all([
    prisma.note.findMany({ where: { userId: user.id }, orderBy: { updatedAt: "desc" }, include: { booking: { select: { id: true, eventName: true } } } }),
    prisma.bookingRequest.findMany({
      where: user.role === "TEAM" ? { staff: { some: { userId: user.id, status: { in: ["OFFEN", "ZUGESAGT"] } } } } : { status: { notIn: ["ABGESAGT", "ABGERECHNET"] } },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, number: true, eventName: true },
    }),
  ]);
  return (
    <div>
      <H>Neue Notiz</H>
      <Box>
        <form action={saveNote} className="space-y-2">
          <textarea name="text" rows={3} placeholder="Notiz …" className="input" required />
          <select name="bookingId" className="input"><option value="">ohne Job (nur für mich)</option>{jobs.map((j) => <option key={j.id} value={j.id}>#{j.number} {j.eventName}</option>)}</select>
          <label className="flex items-center gap-2 text-sm text-neutral-400"><input type="checkbox" name="shared" className="size-4 accent-amber-500" />beim Job fürs Team sichtbar</label>
          <button className="btn-primary w-full">Speichern</button>
        </form>
      </Box>
      <H>Meine Notizen</H>
      {notes.length === 0 && <Empty>Noch keine Notizen.</Empty>}
      {notes.map((n) => (
        <Box key={n.id}>
          {n.booking && <Link href={`/app/projekt/${n.booking.id}`} className="text-xs text-amber-400">{n.booking.eventName}{n.shared ? " · fürs Team sichtbar" : ""}</Link>}
          <form action={saveNote} className="mt-1 space-y-2">
            <input type="hidden" name="id" value={n.id} />
            <input type="hidden" name="bookingId" value={n.bookingId ?? ""} />
            {n.shared && <input type="hidden" name="shared" value="on" />}
            <textarea name="text" defaultValue={n.text} rows={3} className="input text-sm" />
            <div className="flex justify-between text-xs text-neutral-500">
              <span>{n.updatedAt.toLocaleString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
              <span className="flex gap-2"><button formAction={deleteNote} className="text-red-400">Löschen</button><button className="text-amber-400">Speichern</button></span>
            </div>
          </form>
        </Box>
      ))}
    </div>
  );
}
