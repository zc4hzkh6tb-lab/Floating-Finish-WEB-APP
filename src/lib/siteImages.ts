// Grenzen für Bilder der Kundenseiten, genutzt auf Server und Client
export const MAX_IMAGE = 4 * 1024 * 1024;
export const MAX_IMAGES = 300;
export const MAX_EDGE = 2200; // längste Seite in Pixeln

export type SiteImageInfo = { id: string; name: string; width: number; height: number; size: number };
