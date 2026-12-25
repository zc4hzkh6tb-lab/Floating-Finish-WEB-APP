"use server";

import { gate } from "@/lib/gate";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireBackoffice } from "@/lib/auth";
import { parseDay as d, parseEventRows } from "@/lib/eventRows";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const done = () => { revalidatePath("/backoffice/termine"); revalidatePath("/backoffice/karte"); };

export async function saveSeriesEvent(f: FormData) {
  await gate("jobs", "termine.saveSeriesEvent", "Serientermin speichern", f);
  await requireBackoffice();
  const id = s(f, "id");
  const date = d(s(f, "date"));
  if (!date || !s(f, "name") || !s(f, "seriesId")) return;
  const data = { seriesId: s(f, "seriesId"), name: s(f, "name"), date, endDate: d(s(f, "endDate")), place: s(f, "place") || s(f, "name"), notes: s(f, "notes") || null, bookingId: s(f, "bookingId") || null };
  if (id) await prisma.seriesEvent.update({ where: { id }, data });
  else await prisma.seriesEvent.create({ data });
  done();
}

/** Mehrere Termine einfügen, eine Zeile je Termin: Datum; Name; Ort (Datum als TT.MM.JJJJ oder JJJJ-MM-TT, optional Bis-Datum mit „-“). */
export async function importSeriesEvents(f: FormData) {
  await gate("jobs", "termine.importSeriesEvents", "Serientermine importieren", f);
  await requireBackoffice();
  const seriesId = s(f, "seriesId");
  const data = parseEventRows(s(f, "rows")).map((r) => ({ ...r, seriesId, place: r.place || r.name }));
  if (data.length) await prisma.seriesEvent.createMany({ data });
  done();
}

export async function deleteSeriesEvent(f: FormData) {
  await gate("jobs", "termine.deleteSeriesEvent", "Serientermin löschen", f);
  await requireBackoffice();
  await prisma.seriesEvent.delete({ where: { id: s(f, "id") } });
  done();
}
