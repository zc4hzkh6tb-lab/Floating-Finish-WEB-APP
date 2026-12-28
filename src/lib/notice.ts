// Hinweis in der Team-App, den Personen regelmäßig bestätigen. Texte und Abstand sind im Backoffice änderbar.
import { EMPLOYMENT_KEYS, type Employment } from "./employment";

export type Notice = { active: boolean; kinds: Employment[]; days: number; title: string; text: string; check: string; button: string };
/** Was die Person sieht und bestätigt. */
export type NoticeContent = Pick<Notice, "title" | "text" | "check">;

export const NOTICE_DEFAULT: Notice = {
  active: true,
  kinds: ["FREI"],
  days: 90,
  title: "Hinweis zur freien Mitarbeit",
  text: `Du arbeitest als selbstständige Person mit {firma} zusammen. Du handelst für dich selbst, in eigenem Namen und auf eigene Rechnung.

• Über diese App stimmen wir nur Verfügbarkeiten und einzelne Aufträge ab. Die Nutzung, eine Anfrage oder deine eingetragene Verfügbarkeit verpflichten weder dich noch {firma} zu etwas. Es entsteht dadurch kein Arbeitsverhältnis und kein Anspruch auf Aufträge.
• Du entscheidest bei jeder Anfrage frei, ob du zusagst oder absagst. Erst mit deiner Zusage übernimmst du diesen einen Auftrag zu den vereinbarten Bedingungen.
• Wie du deine Leistung erbringst, organisierst du selbst. Du kannst jederzeit auch für andere Auftraggeber arbeiten.
• Um Steuern, Sozialversicherung und deine Versicherungen kümmerst du dich selbst.
• Vor Ort gelten die Sicherheitsvorschriften und die technischen Vorgaben von {firma} und dem Veranstalter. Sie dienen der Sicherheit aller und dem vereinbarten Ergebnis. Deine Arbeitsweise bestimmst du im Übrigen selbst.`,
  check: "Ich habe den Hinweis gelesen und akzeptiere ihn.",
  button: "Jetzt weitermachen",
};
export const MAX_NOTICE_DAYS = 730;

/** Prüft gespeicherte oder eingegebene Werte. Leere Texte fallen auf den Vorschlag zurück. */
export function cleanNotice(v: unknown): Notice {
  const x = (v && typeof v === "object" ? v : {}) as Partial<Record<keyof Notice, unknown>>;
  const s = (k: "title" | "text" | "check" | "button", max: number) => (typeof x[k] === "string" && x[k].trim() ? x[k].replace(/\r\n/g, "\n").trim().slice(0, max) : NOTICE_DEFAULT[k]);
  const days = Math.round(Number(x.days));
  return {
    active: typeof x.active === "boolean" ? x.active : NOTICE_DEFAULT.active,
    kinds: Array.isArray(x.kinds) ? EMPLOYMENT_KEYS.filter((k) => (x.kinds as unknown[]).includes(k)) : NOTICE_DEFAULT.kinds,
    days: days >= 1 ? Math.min(days, MAX_NOTICE_DAYS) : NOTICE_DEFAULT.days,
    title: s("title", 120),
    text: s("text", 6000),
    check: s("check", 300),
    button: s("button", 60),
  };
}

export const nextDue = (confirmedAt: Date, days: number) => new Date(+confirmedAt + days * 864e5);

/** Nur Ziele in der Team-App, damit niemand auf fremde Seiten umgeleitet wird. */
export const safeNext = (v: unknown) => (typeof v === "string" && /^\/app([/?]|$)/.test(v) ? v : "/app");
