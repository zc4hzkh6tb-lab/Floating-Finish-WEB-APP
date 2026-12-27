"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import type { Prisma } from "@prisma/client";
import { mailOfferAccepted } from "@/lib/autoMail";
import { prisma } from "@/lib/db";
import { buildFolder, folderHash } from "@/lib/folderDb";
import { offerExpired } from "@/lib/offers";
import { siteOrigin } from "@/lib/project";
import { sendPush } from "@/lib/push";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Öffentlich (ohne Anmeldung): Kunde bestätigt das Angebot verbindlich oder lehnt ab. Abgesichert über den geheimen Link. */
async function respondOffer(f: FormData, accept: boolean) {
  const token = str(f, "token");
  const o = token ? await prisma.offer.findUnique({ where: { publicToken: token }, include: { booking: true } }) : null;
  if (!o) redirect("/");
  const back = (q = "") => redirect(`/angebot/${token}${q}#bestaetigen`);
  if (o.status !== "VERSENDET" || offerExpired(o)) back();
  const name = str(f, "name").slice(0, 200);
  const note = str(f, "note").slice(0, 2000) || null;
  const sig = str(f, "signature");
  if (accept && (!name || f.get("agree") !== "on")) back("?fehler=1");
  const at = new Date();
  let folder = null;
  let hash = null;
  if (accept) {
    // Es zählt nur, was der Kunde wirklich gesehen hat: Wurde die Mappe inzwischen geändert, muss er neu prüfen
    folder = (await buildFolder(o.id))!;
    hash = folderHash(folder);
    if (hash !== str(f, "stand")) back("?geaendert=1");
  }
  // status in der Bedingung: zwei gleichzeitige Klicks lösen nur eine Bestätigung aus
  const { count } = await prisma.offer.updateMany({
    where: { id: o.id, status: "VERSENDET" },
    data: accept
      ? { status: "ANGENOMMEN", acceptedBy: name, acceptedAt: at, signature: sig.startsWith("data:image/png") && sig.length < 400_000 ? sig : null, customerNote: note, accepted: folder as unknown as Prisma.InputJsonValue, acceptedHash: hash }
      : { status: "ABGELEHNT", customerNote: note, acceptedBy: name || null },
  });
  if (!count) back();
  await prisma.bookingEvent.create({ data: { bookingId: o.bookingId, text: `Angebot A-${o.number} online ${accept ? `verbindlich bestätigt von ${name} (Prüfsumme ${hash!.slice(0, 12)})` : "abgelehnt"}${note ? `: „${note}“` : ""}`, actor: "Kunde (online)" } });
  // Nachfass-Wiedervorlagen erledigen (bei Annahme alle Varianten des Jobs)
  await prisma.task.updateMany({ where: { bookingId: o.bookingId, auto: "ANGEBOT_NACHFASSEN", done: false, ...(accept ? {} : { offerId: o.id }) }, data: { done: true, doneAt: at, doneBy: "Kunde (online)" } });
  if (accept) {
    // Nur vorwärts: Ein schon weiter geplanter Job fällt nicht zurück
    await prisma.bookingRequest.updateMany({ where: { id: o.bookingId, status: { in: ["SCHNELLANFRAGE", "ANFRAGE", "ANGEBOT"] } }, data: { status: "BESTAETIGT" } });
    // andere offene Varianten desselben Jobs sind damit erledigt
    await prisma.offer.updateMany({ where: { bookingId: o.bookingId, id: { not: o.id }, status: { in: ["ENTWURF", "VERSENDET"] } }, data: { status: "ABGELEHNT" } });
    const origin = await siteOrigin();
    after(() => mailOfferAccepted(o.bookingId, folder!, name, at, `${origin}/angebot/${token}`, origin));
  }
  const office = await prisma.user.findMany({ where: { active: true, role: { in: ["ADMIN", "PLANUNG"] } }, select: { id: true } });
  await sendPush(office.map((u) => u.id), { title: accept ? "Angebot verbindlich bestätigt 🎉" : "Angebot abgelehnt", body: `A-${o.number} · ${o.booking.eventName}`, url: `/backoffice/angebote/${o.id}`, tag: `angebot-${o.id}` }).catch(() => null);
  back("?danke=1");
}

export async function acceptOffer(f: FormData) {
  return respondOffer(f, true);
}
export async function declineOffer(f: FormData) {
  return respondOffer(f, false);
}
