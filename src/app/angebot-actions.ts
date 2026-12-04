"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { sendPush } from "@/lib/push";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();


/** Öffentlich (ohne Anmeldung): Kunde nimmt das Angebot über den Link an oder lehnt ab. Abgesichert über den geheimen Link. */
export async function respondOffer(f: FormData) {
  const token = str(f, "token");
  const o = token ? await prisma.offer.findUnique({ where: { publicToken: token }, include: { booking: true } }) : null;
  if (!o) redirect("/");
  if (o.status === "ANGENOMMEN" || o.status === "ABGELEHNT") redirect(`/angebot/${token}`);
  const accept = str(f, "answer") === "ja";
  const name = str(f, "name").slice(0, 200);
  const note = str(f, "note").slice(0, 2000) || null;
  const sig = str(f, "signature");
  if (accept && (!name || f.get("agree") !== "on")) redirect(`/angebot/${token}?fehler=1`);
  await prisma.offer.update({
    where: { id: o.id },
    data: accept
      ? { status: "ANGENOMMEN", acceptedBy: name, acceptedAt: new Date(), signature: sig.startsWith("data:image/png") && sig.length < 400_000 ? sig : null, customerNote: note }
      : { status: "ABGELEHNT", customerNote: note, acceptedBy: name || null },
  });
  await prisma.bookingEvent.create({ data: { bookingId: o.bookingId, text: `Angebot A-${o.number} online ${accept ? `angenommen von ${name}` : "abgelehnt"}${note ? `: „${note}“` : ""}`, actor: "Kunde (online)" } });
  // Nachfass-Wiedervorlagen erledigen (bei Annahme alle Varianten des Jobs)
  await prisma.task.updateMany({ where: { bookingId: o.bookingId, auto: "ANGEBOT_NACHFASSEN", done: false, ...(accept ? {} : { offerId: o.id }) }, data: { done: true, doneAt: new Date(), doneBy: "Kunde (online)" } });
  if (accept) {
    await prisma.bookingRequest.update({ where: { id: o.bookingId }, data: { status: "BESTAETIGT" } });
    // andere offene Varianten desselben Jobs sind damit erledigt
    await prisma.offer.updateMany({ where: { bookingId: o.bookingId, id: { not: o.id }, status: { in: ["ENTWURF", "VERSENDET"] } }, data: { status: "ABGELEHNT" } });
  }
  const office = await prisma.user.findMany({ where: { active: true, role: { in: ["ADMIN", "PLANUNG"] } }, select: { id: true } });
  await sendPush(office.map((u) => u.id), { title: accept ? "Angebot angenommen 🎉" : "Angebot abgelehnt", body: `A-${o.number} · ${o.booking.eventName}`, url: `/backoffice/angebote/${o.id}`, tag: `angebot-${o.id}` }).catch(() => null);
  redirect(`/angebot/${token}?danke=1`);
}

export async function acceptOffer(f: FormData) {
  f.set("answer", "ja");
  return respondOffer(f);
}
export async function declineOffer(f: FormData) {
  f.set("answer", "nein");
  return respondOffer(f);
}
