import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { calendarGroups, canEditEvent, isOfficeEditor, iso, todayDe } from "@/lib/calendar";
import { parseDay } from "@/lib/eventRows";
import { prisma } from "@/lib/db";
import { fmtDay } from "@/lib/labels";
import { deleteCalendarEvent, saveCalendarEvent } from "@/app/calendar-actions";
import { L } from "@/app/backoffice/ui";
import type { CalBase } from "./CalendarViews";

/** Termin ansehen, anlegen oder ändern. Wird in App und Backoffice genutzt. */
export async function EventEditor({ base, id, date }: { base: CalBase; id?: string; date?: string }) {
  const user = await requireUser();
  const office = await isOfficeEditor(user);
  const e = id ? await prisma.calendarEvent.findUnique({ where: { id }, include: { group: true, user: { select: { name: true } } } }) : null;
  if (id && (!e || (!e.group && e.userId !== user.id) || e.group?.active === false)) notFound();
  const back = `${base}/kalender?monat=${iso(e?.date ?? parseDay(date ?? "") ?? todayDe()).slice(0, 7)}`;
  const title = !e ? "Termin eintragen" : e.title;
  const head = (
    <>
      <Link href={back} className="text-sm text-amber-400">← Kalender</Link>
      <h1 className="text-xl font-bold">{title}</h1>
    </>
  );
  if (e && !canEditEvent(e, user.id, office))
    return (
      <div className="space-y-3">
        {head}
        <p>{fmtDay(e.date)}{e.endDate && ` – ${fmtDay(e.endDate)}`}{e.startTime && `, ${e.startTime}${e.endTime ? `–${e.endTime}` : ""} Uhr`}</p>
        {e.place && <p className="text-neutral-300">{e.place}</p>}
        {e.notes && <p className="whitespace-pre-wrap text-neutral-300">{e.notes}</p>}
        <p className="text-sm text-neutral-500">{e.group?.name}{e.user && ` · eingetragen von ${e.user.name}`}</p>
      </div>
    );
  // Mitarbeiter ohne Büro-Rechte sehen nur Gruppen, in die sie eintragen dürfen
  const groups = (await calendarGroups()).filter((g) => office || g.teamCanAdd);
  return (
    <div className="space-y-3">
      {head}
      <form action={saveCalendarEvent} className="space-y-3">
        <input type="hidden" name="base" value={base} />
        {e && <input type="hidden" name="id" value={e.id} />}
        <L label="Titel"><input name="title" defaultValue={e?.title} className="input" required maxLength={200} /></L>
        {e && !e.groupId ? (
          <p className="text-sm text-neutral-400">Privater Termin, nur für dich sichtbar.</p>
        ) : (
          <L label="Für wen">
            <select name="groupId" defaultValue={e?.groupId ?? ""} className="input">
              {!e && <option value="">Nur für mich (privat)</option>}
              <optgroup label="Für alle sichtbar">{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</optgroup>
            </select>
          </L>
        )}
        <div className="grid grid-cols-2 gap-3">
          <L label="Datum"><input name="date" type="date" defaultValue={e ? iso(e.date) : parseDay(date ?? "") ? date : ""} className="input" required /></L>
          <L label="bis (optional)"><input name="endDate" type="date" defaultValue={e?.endDate ? iso(e.endDate) : ""} className="input" /></L>
          <L label="von (leer = ganztägig)"><input name="startTime" type="time" defaultValue={e?.startTime ?? ""} className="input" /></L>
          <L label="bis"><input name="endTime" type="time" defaultValue={e?.endTime ?? ""} className="input" /></L>
        </div>
        <L label="Ort"><input name="place" defaultValue={e?.place ?? ""} className="input" /></L>
        <L label="Notiz"><textarea name="notes" rows={3} defaultValue={e?.notes ?? ""} className="input" /></L>
        <button className="btn-primary w-full">Speichern</button>
      </form>
      {e && (
        <form action={deleteCalendarEvent}>
          <input type="hidden" name="base" value={base} />
          <input type="hidden" name="id" value={e.id} />
          <button className="btn-ghost w-full !border-red-900 text-red-400">Termin löschen</button>
        </form>
      )}
    </div>
  );
}
