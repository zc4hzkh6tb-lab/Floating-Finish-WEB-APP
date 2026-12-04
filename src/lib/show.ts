// Sendeablauf und Technik-Check (Server und Client)
export const RUNDOWN_KINDS: Record<string, { label: string; color: string }> = {
  KLASSE: { label: "Klasse / Lauf", color: "#16a34a" },
  WERBUNG: { label: "Werbung / Sponsor", color: "#f59e0b" },
  PAUSE: { label: "Pause", color: "#737373" },
  INTERVIEW: { label: "Interview", color: "#0ea5e9" },
  SIEGEREHRUNG: { label: "Siegerehrung", color: "#a855f7" },
  SONSTIGES: { label: "Sonstiges", color: "#64748b" },
};
export const TECH_ITEMS = [
  "Strom stabil und abgesichert",
  "Internet erreichbar, Upload ausreichend",
  "Stream-Ziel und Schlüssel getestet",
  "Private Testsendung in Ordnung",
  "Ton (Kommentar, Atmo) in Ordnung",
  "Alle Kameras mit Signal in der Regie",
  "Intercom / Funk funktioniert",
  "Backup-Aufnahme läuft",
  "LED-Wand / Bespielung getestet",
];
