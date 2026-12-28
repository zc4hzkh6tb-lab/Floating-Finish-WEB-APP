// Beschäftigungsart je Person. Gespeichert wird der Klartext in User.employment.
export const EMPLOYMENT = { FEST: "Festangestellt", MINI: "Minijobber", FREI: "Freier Mitarbeiter" } as const;
export type Employment = keyof typeof EMPLOYMENT;
export const EMPLOYMENT_KEYS = Object.keys(EMPLOYMENT) as Employment[];

/** Erkennt auch ältere Freitexte wie „Freelancer“ oder „Minijob“. null = ohne Angabe oder nicht erkannt. */
export function employmentOf(text: string | null | undefined): Employment | null {
  const t = (text ?? "").trim().toLowerCase();
  if (/^frei|freelanc|selbst(st)?ändig/.test(t)) return "FREI";
  if (/mini|geringf/.test(t)) return "MINI";
  if (/^fest|vollzeit|teilzeit|^angestellt/.test(t)) return "FEST";
  return null;
}
