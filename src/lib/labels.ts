import type { BookingStatus } from "@prisma/client";

export const STATUS_LABEL: Record<BookingStatus, string> = {
  SCHNELLANFRAGE: "Schnellanfrage",
  ANFRAGE: "Anfrage",
  ANGEBOT: "Angebot",
  BESTAETIGT: "Auftrag",
  IN_PLANUNG: "In Planung",
  DURCHGEFUEHRT: "Durchgeführt",
  ABGERECHNET: "Abgerechnet",
  ABGESAGT: "Abgesagt",
};

export const fmtDay = (d: Date) => d.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });

export const STATUS_STYLE: Record<BookingStatus, string> = {
  SCHNELLANFRAGE: "bg-cyan-500/15 text-cyan-200 ring-cyan-500/40",
  ANFRAGE: "bg-sky-500/15 text-sky-300 ring-sky-500/40",
  ANGEBOT: "bg-amber-500/15 text-amber-300 ring-amber-500/40",
  BESTAETIGT: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/40",
  IN_PLANUNG: "bg-violet-500/15 text-violet-300 ring-violet-500/40",
  DURCHGEFUEHRT: "bg-teal-500/15 text-teal-300 ring-teal-500/40",
  ABGERECHNET: "bg-neutral-500/15 text-neutral-300 ring-neutral-500/40",
  ABGESAGT: "bg-red-500/15 text-red-300 ring-red-500/40",
};

export const STATUS_BAR: Record<BookingStatus, string> = {
  SCHNELLANFRAGE: "border-l-cyan-400",
  ANFRAGE: "border-l-sky-500",
  ANGEBOT: "border-l-amber-500",
  BESTAETIGT: "border-l-emerald-500",
  IN_PLANUNG: "border-l-violet-500",
  DURCHGEFUEHRT: "border-l-teal-500",
  ABGERECHNET: "border-l-neutral-500",
  ABGESAGT: "border-l-red-500",
};

export const ADDON_GROUP = { KAMERA: "Kameraperspektiven", ADDON: "Add-ons", SONSTIGES: "Sonstiges (Sprecher, Interviews …)", LED: "LED-Wand" } as const;
export const ARTICLE_KIND = { GERAET: "Gerät", ZUBEHOER: "Zubehör", KABEL: "Kabel", VERBRAUCH: "Verbrauchsmaterial" } as const;
export const UNIT_STATUS = { OK: "einsatzbereit", DEFEKT: "defekt", REPARATUR: "in Reparatur", VERLIEHEN: "verliehen", AUSGEMUSTERT: "ausgemustert" } as const;
export const OFFER_STATUS = { ENTWURF: "Entwurf", VERSENDET: "versendet", ANGENOMMEN: "angenommen", ABGELEHNT: "abgelehnt" } as const;
export const SOURCE_LABEL: Record<string, string> = { BUCHUNG: "Buchungstool", SCHNELL: "Schnellanfrage", INTERN: "intern erfasst" };
export const eur = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });

/** Phasen der Übersicht: Schnellanfrage → Anfrage → Angebot → Auftrag → abgeschlossen */
export const STAGES = [
  ["schnell", "Schnellanfragen", ["SCHNELLANFRAGE"]],
  ["anfragen", "Anfragen", ["ANFRAGE"]],
  ["angebote", "Angebote", ["ANGEBOT"]],
  ["auftraege", "Aufträge", ["BESTAETIGT", "IN_PLANUNG"]],
  ["abgeschlossen", "Abgeschlossen", ["DURCHGEFUEHRT", "ABGERECHNET"]],
  ["abgesagt", "Abgesagt", ["ABGESAGT"]],
] as const;

export const DOC_TYPES: Record<string, string> = {
  AUFTRAGSBESTAETIGUNG: "Auftragsbestätigung",
  LIEFERSCHEIN: "Lieferschein",
  PACKLISTE: "Packliste",
  ZUMIETANFRAGE: "Zumietanfrage",
  KABELLISTE: "Kabelliste",
  ABSCHNITTSLISTE: "Abschnitts-Packliste",
};
