export const CAL_VIEWS = [
  ["jobs", "Nur meine Jobs"],
  ["meine", "Meine Termine"],
  ["alle", "Alle Termine"],
] as const;
export type CalView = (typeof CAL_VIEWS)[number][0];

/** Serientermine lassen sich wie eine Gruppe ein- und ausblenden. */
export const SERIES_KEY = "serien";
