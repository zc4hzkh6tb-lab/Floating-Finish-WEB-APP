// Eigene Plan-Symbole (24 × 24, Strichzeichnung in der Symbolfarbe).
// Neue Formen hier ergänzen; welche Symbole es im Plan gibt, steht in den Stammdaten.

type IconDef = { label: string; group: string; body: React.ReactNode };

const cam = (
  <>
    <rect x="2.5" y="8" width="12" height="8" rx="1.5" />
    <path d="M14.5 10.5 20.5 7.5v9l-6-3z" />
  </>
);

export const PLAN_ICONS: Record<string, IconDef> = {
  CAM_MANNED: {
    label: "Kamera bemannt",
    group: "Kameras",
    body: (
      <>
        <rect x="5" y="3.5" width="10" height="6.5" rx="1.2" />
        <path d="M15 5.5 20 3v8.5L15 9z" />
        <path d="M10 10v4M10 14l-4.5 7M10 14l4.5 7M10 14v7" />
        <circle cx="19" cy="17" r="1.8" />
        <path d="M16 22c0-2 1.3-3 3-3s3 1 3 3" />
      </>
    ),
  },
  CAM_FIXED: {
    label: "Kamera fest",
    group: "Kameras",
    body: (
      <>
        <path d="M2.5 3v18" />
        <path d="M2.5 12h4" />
        <rect x="6.5" y="8" width="10" height="8" rx="1.5" />
        <path d="M16.5 10.5 21.5 8v8l-5-2.5z" />
      </>
    ),
  },
  CAM_PTZ: {
    label: "PTZ-Kamera",
    group: "Kameras",
    body: (
      <>
        <rect x="7" y="3" width="10" height="4" rx="1" />
        <path d="M4.5 9.5h15v2a7.5 7.5 0 0 1-15 0z" />
        <circle cx="12" cy="13" r="2.5" />
        <path d="M1.5 12h1.5M21 12h1.5" />
      </>
    ),
  },
  CAM_MOBILE: {
    label: "Mobile Kamera",
    group: "Kameras",
    body: (
      <>
        <path d="M7 8V5.5h6V8" />
        <rect x="5" y="8" width="11" height="8" rx="1.5" />
        <path d="M16 10.5 21 8v8l-5-2.5z" />
        <path d="M1.5 9.5h2M1 12h2.5M1.5 14.5h2" />
        <path d="M8 16l-1 5M13 16l1 5" />
      </>
    ),
  },
  CAM_ACTION: {
    label: "Actioncam",
    group: "Kameras",
    body: (
      <>
        <rect x="5" y="6" width="14" height="13" rx="2.5" />
        <circle cx="12" cy="12.5" r="3.5" />
        <circle cx="12" cy="12.5" r="1" />
        <path d="M14 6V4h3v2" />
      </>
    ),
  },
  CAM_ONBOARD: {
    label: "Onboard / Bremswagen",
    group: "Kameras",
    body: (
      <>
        <rect x="8" y="3" width="8" height="6" rx="1.5" />
        <circle cx="12" cy="6" r="1.5" />
        <path d="M12 9v3" />
        <rect x="3" y="12" width="18" height="5" rx="1" />
        <circle cx="7" cy="19.5" r="2" />
        <circle cx="17" cy="19.5" r="2" />
      </>
    ),
  },
  DRONE: {
    label: "Drohne",
    group: "Kameras",
    body: (
      <>
        <rect x="9" y="9" width="6" height="6" rx="1.5" />
        <path d="M9 9 6 6M15 9l3-3M9 15l-3 3M15 15l3 3" />
        <circle cx="5" cy="5" r="2.5" />
        <circle cx="19" cy="5" r="2.5" />
        <circle cx="5" cy="19" r="2.5" />
        <circle cx="19" cy="19" r="2.5" />
      </>
    ),
  },
  CAM_GENERIC: { label: "Kamera allgemein", group: "Kameras", body: cam },

  REGIE: {
    label: "Regie",
    group: "Regie",
    body: (
      <>
        <rect x="2" y="3" width="9" height="7" rx="1" />
        <rect x="13" y="3" width="9" height="7" rx="1" />
        <path d="M1.5 14h21" />
        <path d="M4 14v7M20 14v7" />
        <path d="M8 17h8" />
      </>
    ),
  },
  MIXER: {
    label: "Bildmischer",
    group: "Regie",
    body: (
      <>
        <rect x="2" y="5" width="20" height="14" rx="2" />
        <circle cx="6" cy="9" r="1.2" />
        <circle cx="10" cy="9" r="1.2" />
        <circle cx="14" cy="9" r="1.2" />
        <circle cx="6" cy="13" r="1.2" />
        <circle cx="10" cy="13" r="1.2" />
        <circle cx="14" cy="13" r="1.2" />
        <path d="M18.5 8v8" />
        <path d="M17 11.5h3" />
      </>
    ),
  },
  VIDEO_BOX: {
    label: "Videobahnkiste / Video-Stagebox",
    group: "Regie",
    body: (
      <>
        <rect x="2" y="6" width="20" height="14" rx="1.5" />
        <path d="M2 10h20" />
        <path d="M8 6V3.5h8V6" />
        <rect x="5" y="12.5" width="6" height="4.5" rx="0.6" />
        <path d="M11 13.6 13.5 12v6L11 16.4z" />
        <circle cx="17" cy="14" r="1" />
        <circle cx="17" cy="17.5" r="1" />
      </>
    ),
  },
  MONITOR: {
    label: "Monitor",
    group: "Regie",
    body: (
      <>
        <rect x="2.5" y="4" width="19" height="12" rx="1.5" />
        <path d="M12 16v4M8 20.5h8" />
      </>
    ),
  },
  ENCODER: {
    label: "Streaming / Encoder",
    group: "Regie",
    body: (
      <>
        <rect x="2" y="12" width="20" height="8" rx="1.5" />
        <path d="M6 16h.01M9 16h.01" />
        <path d="M12 9V2.5M9 5.5l3-3 3 3" />
      </>
    ),
  },
  INTERCOM: {
    label: "Intercom / Kommando",
    group: "Regie",
    body: (
      <>
        <rect x="6" y="2.5" width="12" height="19" rx="2" />
        <circle cx="12" cy="8" r="2.5" />
        <path d="M9 14h6M9 17h6" />
      </>
    ),
  },

  MIC: {
    label: "Mikrofon",
    group: "Audio",
    body: (
      <>
        <rect x="9" y="2.5" width="6" height="11" rx="3" />
        <path d="M5.5 11a6.5 6.5 0 0 0 13 0" />
        <path d="M12 17.5v4M8.5 21.5h7" />
      </>
    ),
  },
  MIC_WIRELESS: {
    label: "Funkmikrofon",
    group: "Audio",
    body: (
      <>
        <rect x="5" y="3" width="6" height="8" rx="3" />
        <path d="M8 11l1 10h-2z" />
        <path d="M15 7a3 3 0 0 1 0 4M17.5 5a6 6 0 0 1 0 8M20 3a9 9 0 0 1 0 12" />
      </>
    ),
  },
  HEADSET: {
    label: "Sprecher / Headset",
    group: "Audio",
    body: (
      <>
        <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
        <rect x="2.5" y="13" width="4" height="6" rx="1.5" />
        <rect x="17.5" y="13" width="4" height="6" rx="1.5" />
        <path d="M6.5 18.5c0 2 2 3 5 3" />
        <circle cx="12.5" cy="21.5" r="1" />
      </>
    ),
  },
  RX: {
    label: "Funkempfänger",
    group: "Audio",
    body: (
      <>
        <rect x="2" y="11" width="20" height="9" rx="1.5" />
        <path d="M6 11 4 3M18 11l2-8" />
        <path d="M7 15.5h4M14 15.5h.01M17 15.5h.01" />
      </>
    ),
  },
  STAGEBOX: {
    label: "Stagebox",
    group: "Audio",
    body: (
      <>
        <rect x="2" y="5" width="20" height="14" rx="1.5" />
        <circle cx="6.5" cy="9.5" r="1.6" />
        <circle cx="12" cy="9.5" r="1.6" />
        <circle cx="17.5" cy="9.5" r="1.6" />
        <circle cx="6.5" cy="14.5" r="1.6" />
        <circle cx="12" cy="14.5" r="1.6" />
        <circle cx="17.5" cy="14.5" r="1.6" />
      </>
    ),
  },
  AUDIO_MIXER: {
    label: "Audiomischpult",
    group: "Audio",
    body: (
      <>
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <path d="M6 7v10M10 7v10M14 7v10M18 7v10" />
        <path d="M4.8 13h2.4M8.8 9h2.4M12.8 15h2.4M16.8 11h2.4" />
      </>
    ),
  },
  SPEAKER: {
    label: "Lautsprecher / PA",
    group: "Audio",
    body: (
      <>
        <rect x="5" y="2.5" width="14" height="19" rx="2" />
        <circle cx="12" cy="14.5" r="4" />
        <circle cx="12" cy="6.5" r="1.5" />
      </>
    ),
  },

  LED_WALL: {
    label: "LED-Wand",
    group: "Technik",
    body: (
      <>
        <rect x="2" y="3" width="20" height="13" rx="1" />
        <path d="M2 7.3h20M2 11.6h20M7 3v13M12 3v13M17 3v13" />
        <path d="M6 16l-2 5M18 16l2 5" />
      </>
    ),
  },
  ROUTER: {
    label: "Internet / Router",
    group: "Technik",
    body: (
      <>
        <rect x="2.5" y="14" width="19" height="6" rx="1.5" />
        <path d="M6 17h.01M9 17h.01" />
        <path d="M16 14V9" />
        <path d="M12.5 7a5 5 0 0 1 7 0M10 4.5a8.5 8.5 0 0 1 12 0" />
      </>
    ),
  },
  POWER: {
    label: "Strom",
    group: "Technik",
    body: <path d="M13.5 2 5 13.5h6.5L10 22l9-12h-6.5z" />,
  },
  WATER: {
    label: "Wasser",
    group: "Technik",
    body: <path d="M12 2.5S5.5 10 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10 12 2.5 12 2.5zM9 15a3 3 0 0 0 3 3" />,
  },
  DISTRIBUTOR: {
    label: "Stromverteiler",
    group: "Technik",
    body: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <circle cx="8.5" cy="8.5" r="2" />
        <circle cx="15.5" cy="8.5" r="2" />
        <circle cx="8.5" cy="15.5" r="2" />
        <circle cx="15.5" cy="15.5" r="2" />
      </>
    ),
  },
  FLAG: {
    label: "Start / Ziel",
    group: "Strecke",
    body: (
      <>
        <path d="M5 21.5V3" />
        <path d="M5 4h14l-3 4.5 3 4.5H5" />
      </>
    ),
  },
  SLED: {
    label: "Bremswagen",
    group: "Strecke",
    body: (
      <>
        <rect x="3" y="8" width="13" height="8" rx="1" />
        <path d="M16 12h5M19 10v4" />
        <circle cx="6.5" cy="18.5" r="2" />
        <circle cx="12.5" cy="18.5" r="2" />
      </>
    ),
  },
  LASER: {
    label: "Laserwagen / Messung",
    group: "Strecke",
    body: (
      <>
        <rect x="2" y="11" width="13" height="6" rx="1" />
        <circle cx="5.5" cy="19.5" r="2" />
        <circle cx="11.5" cy="19.5" r="2" />
        <path d="M8.5 11V7.5h3V11" />
        <path d="M11.5 9h4M17 9h1.5M20 9h2" />
        <path d="M18 4.5l1.5 1.5M18 13.5l1.5-1.5" />
      </>
    ),
  },
  EARTH_WALL: {
    label: "Erdwall",
    group: "Strecke",
    body: (
      <>
        <path d="M1.5 19.5h21" />
        <path d="M3 19.5c2-6 5-10 9-10s7 4 9 10" />
        <path d="M8 15.5h.01M12 13h.01M16 15.5h.01M10 17.5h.01M14 17.5h.01" />
      </>
    ),
  },
  GENERIC: {
    label: "Punkt allgemein",
    group: "Sonstiges",
    body: (
      <>
        <circle cx="12" cy="12" r="8" />
        <circle cx="12" cy="12" r="2.5" />
      </>
    ),
  },
};

export const ICON_KEYS = Object.keys(PLAN_ICONS);

/** Ebene im Plan, zu der ein Symbol gehört. */
export const planLayer = (shape?: string) => (shape ? (PLAN_ICONS[shape]?.group ?? "Sonstiges") : "Sonstiges");

/** Zeichnet ein Symbol als <g> innerhalb eines SVG (Mittelpunkt 0/0, Größe size). */
export function IconGlyph({ shape, color, size = 24 }: { shape: string; color: string; size?: number }) {
  const def = PLAN_ICONS[shape] ?? PLAN_ICONS.GENERIC;
  const s = size / 24;
  return (
    <g transform={`translate(${-size / 2} ${-size / 2}) scale(${s})`} fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      {def.body}
    </g>
  );
}

/** Symbol als eigenständiges kleines SVG, z. B. für Buttons und Legenden. */
export function IconSvg({ shape, color = "currentColor", size = 20, className = "" }: { shape: string; color?: string; size?: number; className?: string }) {
  const def = PLAN_ICONS[shape] ?? PLAN_ICONS.GENERIC;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {def.body}
    </svg>
  );
}
