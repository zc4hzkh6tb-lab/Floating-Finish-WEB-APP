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

/** Einfache HTML-Fassung einer Textmail, auf Wunsch mit Knopf. */
export function mailHtml(text: string, button?: { label: string; url: string } | null) {
  const btn = button ? `<p style="margin:28px 0"><a href="${esc(button.url)}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;font-weight:bold;padding:14px 22px;border-radius:8px">${esc(button.label)}</a></p><p style="font-size:12px;color:#666">Falls der Knopf nicht geht: ${esc(button.url)}</p>` : "";
  return `<!doctype html><html lang="de"><body style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#111"><div style="max-width:600px">${esc(text).replace(/\n/g, "<br>")}${btn}</div></body></html>`;
}

export const isEmailList = (s: string) => s.split(/[,;]\s*/).filter(Boolean).every((x) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(x.trim()));
