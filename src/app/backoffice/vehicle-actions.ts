"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { gate } from "@/lib/gate";
import { requireBackoffice } from "@/lib/auth";
import { travelInfo } from "@/lib/logistics";
import { driverBlock, jobDrivers } from "@/lib/drivers";
import { getSettings } from "@/lib/settings";
import { sendPush } from "@/lib/push";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => { const v = parseFloat(str(f, k).replace(",", ".")); return Number.isFinite(v) ? v : null; };


export async function saveVehicle(f: FormData) {
  await gate("material", "vehicle.saveVehicle", "Fahrzeug speichern", f);
  const id = str(f, "id");
  const data = { name: str(f, "name"), plate: str(f, "plate") || null, payloadKg: num(f, "payloadKg"), volumeM3: num(f, "volumeM3"), licenseId: str(f, "licenseId") || null, notes: str(f, "notes") || null, active: id ? f.get("active") === "on" : true };
  if (!data.name) return;
  if (id) await prisma.vehicle.update({ where: { id }, data });
  else await prisma.vehicle.create({ data });
  revalidatePath("/backoffice/fahrzeuge");
}
export async function deleteVehicle(f: FormData) {
  await gate("material", "vehicle.deleteVehicle", "Fahrzeug löschen", f);
  await prisma.vehicle.delete({ where: { id: str(f, "id") } });
  revalidatePath("/backoffice/fahrzeuge");
}

export async function assignVehicle(f: FormData) {
  await gate("jobs", "vehicle.assignVehicle", "Fahrzeug einplanen", f);
  const bookingId = str(f, "id");
  const vehicleId = str(f, "vehicleId");
  if (!vehicleId) return;
  const driverId = str(f, "driverId") || null;
  if (driverId) {
    const [vehicle, drivers] = await Promise.all([prisma.vehicle.findUnique({ where: { id: vehicleId }, include: { license: true } }), jobDrivers(bookingId)]);
    const d = drivers.find((x) => x.id === driverId);
    if (!d || driverBlock(d, vehicle?.license?.name)) return; // steht im Formular schon als „nicht möglich“
  }
  await prisma.jobVehicle.upsert({ where: { bookingId_vehicleId: { bookingId, vehicleId } }, create: { bookingId, vehicleId, driverId, note: str(f, "note") || null }, update: { driverId, note: str(f, "note") || null } });
  revalidatePath(`/backoffice/anfragen/${bookingId}`);
}
export async function removeJobVehicle(f: FormData) {
  await gate("jobs", "vehicle.removeJobVehicle", "Fahrzeug entfernen", f);
  await prisma.jobVehicle.delete({ where: { id: str(f, "jobVehicleId") } });
  revalidatePath(`/backoffice/anfragen/${str(f, "id")}`);
}

/** Abfahrtszeit vorschlagen: Aufbau (oder VA-Beginn) minus Fahrtzeit minus Puffer – als Zeit fürs Team eintragen und Team benachrichtigen. */
export async function setDeparture(f: FormData) {
  await gate("jobs", "vehicle.setDeparture", "Abfahrt eintragen", f);
  const u = await requireBackoffice();
  const bookingId = str(f, "id");
  const [days, times, travel, s] = await Promise.all([
    prisma.bookingDay.findMany({ where: { bookingId }, orderBy: { date: "asc" }, take: 1 }),
    prisma.bookingTime.findMany({ where: { bookingId }, orderBy: [{ date: "asc" }, { time: "asc" }] }),
    travelInfo(bookingId),
    getSettings(),
  ]);
  const first = days[0];
  if (!first || travel.minutes == null) return;
  const setup = times.find((t) => /aufbau/i.test(t.label));
  const base = setup ?? { date: first.date, time: first.startTime };
  const [h, m] = base.time.split(":").map(Number);
  let t = new Date(+base.date + ((h || 0) * 60 + (m || 0)) * 60000);
  t = new Date(+t - (travel.minutes + (parseInt(s.puffer_vor_aufbau, 10) || 0)) * 60000);
  const rounded = new Date(Math.floor(+t / 900000) * 900000); // auf 15 min abrunden
  const date = new Date(rounded.toISOString().slice(0, 10) + "T00:00:00Z");
  const time = rounded.toISOString().slice(11, 16);
  const ex = times.find((x) => x.label === "Abfahrt");
  const note = `ca. ${travel.km} km, ${Math.floor(travel.minutes / 60)}:${String(travel.minutes % 60).padStart(2, "0")} h Fahrt`;
  if (ex) await prisma.bookingTime.update({ where: { id: ex.id }, data: { date, time, note } });
  else await prisma.bookingTime.create({ data: { bookingId, label: "Abfahrt", date, time, note } });
  await prisma.bookingEvent.create({ data: { bookingId, text: `Abfahrt ${date.toLocaleDateString("de-DE", { timeZone: "UTC" })} ${time} eingetragen (${note})`, actor: u.name } });
  const staff = await prisma.staffRequest.findMany({ where: { bookingId, status: "ZUGESAGT" }, select: { userId: true, booking: { select: { eventName: true } } } });
  await sendPush(staff.map((x) => x.userId), { title: `Abfahrt ${staff[0]?.booking.eventName ?? ""}`, body: `${date.toLocaleDateString("de-DE", { timeZone: "UTC" })} um ${time} Uhr`, url: `/app/projekt/${bookingId}`, tag: `zeit-${bookingId}` }).catch(() => null);
  revalidatePath(`/backoffice/anfragen/${bookingId}`);
  revalidatePath(`/app/projekt/${bookingId}`);
}
