"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireBackoffice } from "@/lib/auth";
import { permsOf } from "@/lib/gate";
import { siteOrigin } from "@/lib/project";
import { isEmailList, mailConfigured, mailHtml, sendMail } from "@/lib/mail";
import { getSettings } from "@/lib/settings";

export type MailResult = { ok: boolean; error?: string };

/** Dokument als PDF per E-Mail versenden (PDF wird im Browser aus der Druckansicht erzeugt). Wird im Verlauf protokolliert. */
export async function sendDocMail(f: FormData): Promise<MailResult> {
  const user = await requireBackoffice();
  const perms = await permsOf(user);
  if (perms.jobs !== "EDIT" && perms.angebote !== "EDIT") return { ok: false, error: "Keine Berechtigung zum Versenden." };
  const bookingId = String(f.get("bookingId") ?? "") || null;
  const to = String(f.get("to") ?? "").trim();
  const cc = String(f.get("cc") ?? "").trim() || null;
  const subject = String(f.get("subject") ?? "").trim().slice(0, 200);
  const body = String(f.get("body") ?? "").slice(0, 10000);
  const pdf = f.get("pdf");
  const filename = (String(f.get("filename") ?? "Dokument.pdf").replace(/[^\w.\-# äöüÄÖÜß]/g, "_") || "Dokument.pdf").slice(0, 120);
  if (!to || !isEmailList(to) || (cc && !isEmailList(cc))) return { ok: false, error: "Bitte gültige E-Mail-Adresse(n) eintragen." };
  if (!subject) return { ok: false, error: "Bitte einen Betreff eintragen." };
  if (!mailConfigured()) return { ok: false, error: "E-Mail-Versand ist noch nicht eingerichtet. Bitte PDF herunterladen und aus dem eigenen Mailprogramm senden." };
  const file = pdf instanceof File && pdf.size > 0 ? pdf : null;
  if (file && file.size > 4 * 1024 * 1024) return { ok: false, error: "Das PDF ist größer als 4 MB." };
  const s = await getSettings();
  const text = [body.trim(), s.mail_signatur].filter(Boolean).join("\n\n");
  // Angebot: Knopf zur Online-Bestätigung in die Mail
  const offerId = String(f.get("offerId") ?? "");
  const offer = offerId ? await prisma.offer.findUnique({ where: { id: offerId }, select: { publicToken: true, status: true } }) : null;
  const button = offer?.publicToken && offer.status === "VERSENDET" ? { label: "Angebot ansehen und bestätigen", url: `${await siteOrigin()}/angebot/${offer.publicToken}` } : null;
  let status = "GESENDET";
  let error: string | null = null;
  try {
    await sendMail({ to, cc, replyTo: user.email ?? null, subject, text, html: mailHtml(text, button), attachments: file ? [{ filename, content: Buffer.from(await file.arrayBuffer()), contentType: "application/pdf" }] : [] });
  } catch (e) {
    status = "FEHLER";
    error = e instanceof Error ? e.message.slice(0, 500) : "unbekannter Fehler";
  }
  await prisma.mailLog.create({ data: { bookingId, to, cc, subject, body: text, attachment: file ? filename : null, status, error, sentBy: user.name } });
  if (bookingId && status === "GESENDET") {
    await prisma.bookingEvent.create({ data: { bookingId, text: `E-Mail „${subject}“ an ${to}${file ? ` mit ${filename}` : ""} gesendet`, actor: user.name } });
    revalidatePath(`/backoffice/anfragen/${bookingId}`);
  }
  return status === "GESENDET" ? { ok: true } : { ok: false, error: `Versand fehlgeschlagen: ${error}` };
}
