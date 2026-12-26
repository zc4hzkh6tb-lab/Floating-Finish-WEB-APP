// Grenzen für Kundendateien, genutzt auf Server und Client
export const CHUNK = 8 * 1024 * 1024; // je Anfrage, passt durch nginx/Caddy (20 MB)
export const MAX_FILE = 2000 * 1024 * 1024; // 2 GB je Datei
export const MAX_FILES = 100; // je Job

export const fmtSize = (n: number) => (n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)} GB` : n >= 1024 ** 2 ? `${(n / 1024 ** 2).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`).replace(".", ",");
