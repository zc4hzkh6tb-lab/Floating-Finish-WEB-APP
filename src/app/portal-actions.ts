"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { sendPush } from "@/lib/push";

/** Öffentlich über den geheimen Portal-Link: Kunde lädt Logos/Grafiken hoch (max. 4 MB je Datei). */
export async function portalUpload(f: FormData) {
  const token = String(f.get("token") ?? "");
  const b = token ? await prisma.bookingRequest.findUnique({ where: { portalToken: token }, select: { id: true, number: true, eventName: true } }) : null;
  if (!b) redirect("/");
  const files = f.getAll("file").filter((x): x is File => x instanceof File && x.size > 0);
  const ok = files.filter((x) => x.size <= 4 * 1024 * 1024).slice(0, 5);
  const count = await prisma.customerFile.count({ where: { bookingId: b.id } });
  if (count + ok.length > 40) redirect(`/portal/${token}?fehler=voll`);
  for (const file of ok) {
    await prisma.customerFile.create({ data: { bookingId: b.id, name: file.name.slice(0, 200), mime: file.type || "application/octet-stream", size: file.size, data: Buffer.from(await file.arrayBuffer()), uploadedBy: "Kunde (Portal)" } });
  }
  if (ok.length) {
    await prisma.bookingEvent.create({ data: { bookingId: b.id, text: `Kunde hat ${ok.length} Datei(en) im Portal hochgeladen`, actor: "Kunde (Portal)" } });
    const office = await prisma.user.findMany({ where: { active: true, role: { in: ["ADMIN", "PLANUNG"] } }, select: { id: true } });
    await sendPush(office.map((u) => u.id), { title: "Neue Kundendateien", body: `#${b.number} ${b.eventName}: ${ok.map((x) => x.name).join(", ")}`, url: `/backoffice/anfragen/${b.id}?tab=sendung`, tag: `dateien-${b.id}` }).catch(() => null);
  }
  revalidatePath(`/portal/${token}`);
  redirect(`/portal/${token}?${files.length > ok.length ? "fehler=gross" : "ok=1"}`);
}
