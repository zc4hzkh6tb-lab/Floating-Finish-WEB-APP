// Beistellungen: was der Auftraggeber vor Ort stellen muss. Genutzt auf Server und Client.
export const NEED_AREAS: Record<string, string> = {
  STROM: "Strom",
  WASSER: "Wasser",
  INTERNET: "Internet",
  PLATZ: "Platz und Fläche",
  ZUFAHRT: "Zufahrt",
  PERSONAL: "Personen vor Ort",
  LED: "LED-Wand",
  SONSTIGES: "Sonstiges",
};
/** Plan-Symbole, die einen Anschluss zeigen. */
export const CONNECTION_SHAPES: Record<string, string> = { POWER: "STROM", DISTRIBUTOR: "STROM", WATER: "WASSER", ROUTER: "INTERNET" };
