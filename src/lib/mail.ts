import "server-only";
import nodemailer from "nodemailer";

/**
 * E-Mail-Versand über SMTP. Zugangsdaten nur als Umgebungsvariablen (Vercel → Settings → Environment Variables):
 * SMTP_HOST, SMTP_PORT (587 oder 465), SMTP_USER, SMTP_PASS, MAIL_FROM (z. B. "Floating Finish <info@…>"), optional MAIL_BCC.
 */
export const mailConfigured = () => !!(process.env.SMTP_HOST && process.env.MAIL_FROM);

export async function sendMail(m: { to: string; cc?: string | null; replyTo?: string | null; subject: string; text: string; html?: string; attachments?: { filename: string; content: Buffer; contentType?: string }[] }) {
  if (!mailConfigured()) throw new Error("E-Mail-Versand ist noch nicht eingerichtet (SMTP-Zugang fehlt).");
  const port = Number(process.env.SMTP_PORT ?? 587);
  const t = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  await t.sendMail({ from: process.env.MAIL_FROM, to: m.to, cc: m.cc || undefined, bcc: process.env.MAIL_BCC || undefined, replyTo: m.replyTo || undefined, subject: m.subject, text: m.text, html: m.html, attachments: m.attachments });
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type MailButton = { label: string; url: string };

/** Einfache HTML-Fassung einer Textmail, auf Wunsch mit Knöpfen. Der erste ist hervorgehoben. */
export function mailHtml(text: string, buttons: MailButton[] = []) {
  const style = (first: boolean) => `display:inline-block;background:${first ? "#111" : "#fff"};color:${first ? "#fff" : "#111"};border:2px solid #111;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px`;
  const btn = buttons.map((b, i) => `<p style="margin:${i ? 16 : 28}px 0 0"><a href="${esc(b.url)}" style="${style(i === 0)}">${esc(b.label)}</a></p><p style="margin:6px 0 0;font-size:12px;color:#666">Falls der Knopf nicht geht: ${esc(b.url)}</p>`).join("");
  return `<!doctype html><html lang="de"><body style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#111"><div style="max-width:600px">${esc(text).replace(/\n/g, "<br>")}${btn}</div></body></html>`;
}

/** Textfassung der Knöpfe. */
export const mailLinks = (buttons: MailButton[]) => buttons.map((b) => `${b.label}: ${b.url}`).join("\n");

export const isEmailList = (s: string) => s.split(/[,;]\s*/).filter(Boolean).every((x) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(x.trim()));
