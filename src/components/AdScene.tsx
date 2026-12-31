import { useId } from "react";

/** Gezeichnete Beispielbilder für Werbeflächen, solange kein eigenes Bild hinterlegt ist. Die Schlüssel stehen in AD_SCENES (src/lib/ads.ts). */
const OVERLAY: Record<string, React.ReactNode> = {
  logo: <><rect x="8" y="8" width="26" height="12" rx="3" fill="#dc2626"/><text x="21" y="17" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#fff">LIVE</text><text x="310" y="14" textAnchor="end" fontSize="7.5" fontWeight="600" fill="#fff">Anzeige</text><g><rect x="222" y="18" width="88" height="22" rx="3" fill="#fff"/><text x="266.0" y="32.42" textAnchor="middle" fontWeight="800" fontSize="9.5" fill="#1d6b34">DEINE MARKE</text></g></>,
  klasse: <><rect x="0" y="138" width="320" height="30" fill="#0a0a0a" opacity=".88"/><rect x="0" y="138" width="5" height="30" fill="#ff9a00"/><text x="14" y="150" fontSize="7.5" fill="#bbb">Sponsor der Klasse</text><text x="14" y="162" fontSize="11" fontWeight="700" fill="#fff">3,5 t Standard, präsentiert von</text><g><rect x="212" y="142" width="98" height="22" rx="3" fill="#fff"/><text x="261.0" y="156.6" textAnchor="middle" fontWeight="800" fontSize="10" fill="#1d6b34">DEINE MARKE</text></g></>,
  karte: <><rect width="320" height="180" fill="#0a0a0a" opacity=".86"/><text x="160" y="52" textAnchor="middle" fontSize="10" fill="#bbb">Dieser Livestream wird unterstützt von</text><g><rect x="76" y="66" width="168" height="46" rx="3" fill="#fff"/><text x="160.0" y="95.12" textAnchor="middle" fontWeight="800" fontSize="17" fill="#1d6b34">DEINE MARKE</text></g><text x="160" y="138" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff">Floating<tspan fill="#ff9a00">Finish</tspan></text><text x="310" y="16" textAnchor="end" fontSize="7.5" fontWeight="600" fill="#fff">Anzeige</text></>,
  sprecher: <><g transform="translate(20 124)"><rect width="196" height="40" rx="8" fill="#0a0a0a" opacity=".88"/><g transform="translate(12 9)" fill="none" stroke="#ff9a00" strokeWidth="2.2" strokeLinecap="round"><rect x="5" y="0" width="8" height="14" rx="4"/><path d="M1 9a8 8 0 0 0 16 0M9 17v5"/></g><text x="40" y="17" fontSize="8.5" fill="#fff">„… und ein Gruß an unseren</text><text x="40" y="29" fontSize="8.5" fill="#fff">Partner Deine Marke.“</text></g></>,
  led: <><g transform="translate(176 14)"><rect x="18" y="66" width="5" height="34" fill="#0d0f12"/><rect x="107" y="66" width="5" height="34" fill="#0d0f12"/><rect width="130" height="70" rx="3" fill="#0d0f12"/><rect x="4" y="4" width="122" height="62" fill="#1d6b34"/><text x="65" y="33" textAnchor="middle" fontWeight="800" fontSize="13" fill="#fff">DEINE MARKE</text><text x="65" y="47" textAnchor="middle" fontSize="7.5" fill="#d7f0dd">Werbespot</text><text x="122" y="13" textAnchor="end" fontSize="6.5" fill="#fff">Anzeige</text></g></>,
};

/* Bahn und Traktor hinter jeder Fläche */
const track = (sky: string, ground: string) => (
  <>
    <defs><linearGradient id={sky} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#31445a"/><stop offset="1" stopColor="#8a7a63"/></linearGradient>
    <linearGradient id={ground} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6b4a2c"/><stop offset="1" stopColor="#3c2816"/></linearGradient></defs>
    <rect width="320" height="180" fill={`url(#${sky})`}/>
    <path d="M0 84 Q60 70 120 80 T240 76 T320 82 V110 H0Z" fill="#26331f"/>
    <g fill="#1a1f26">{Array.from({ length: 29 }, (_, i) => <circle key={i} cx={8 + i * 11} cy={96 + (i % 3)} r="4.5" />)}<rect y="99" width="320" height="10"/></g>
    <rect y="108" width="320" height="72" fill={`url(#${ground})`}/><path d="M0 122H320M0 168H320" stroke="#e8dcc8" strokeWidth="1.5" opacity=".6"/>
    <g transform="translate(38 98)"><rect x="0" y="22" width="86" height="16" rx="2" fill="#5b616a"/><rect x="30" y="4" width="34" height="18" rx="2" fill="#767d87"/><circle cx="14" cy="42" r="7" fill="#15171a"/><circle cx="30" cy="42" r="7" fill="#15171a"/><path d="M86 34H108" stroke="#c9c9c9" strokeWidth="2"/></g>
    <g transform="translate(146 82)"><path d="M10 26H92L98 34V50H10Z" fill="#b3261e"/><path d="M12 26L18 6H40L44 26Z" fill="#20262d" stroke="#b3261e" strokeWidth="3"/><rect x="58" y="10" width="4" height="17" fill="#c9c9c9"/><rect x="67" y="10" width="4" height="17" fill="#c9c9c9"/><rect x="76" y="10" width="4" height="17" fill="#c9c9c9"/><circle cx="24" cy="46" r="21" fill="#15171a"/><circle cx="24" cy="46" r="9" fill="#d6a03c"/><circle cx="88" cy="56" r="10" fill="#15171a"/><circle cx="88" cy="56" r="4" fill="#d6a03c"/><path d="M58 8Q50 -14 26 -16Q44 -24 62 -10Q80 -26 98 -18Q84 -12 81 8Z" fill="#111" opacity=".55"/></g></>
);

const web = <><rect width="320" height="180" fill="#111"/><rect width="320" height="22" fill="#1c1c1c"/><text x="12" y="15" fontSize="9" fontWeight="700" fill="#fff">Floating<tspan fill="#ff9a00">Finish</tspan></text><text x="160" y="52" textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff">Unsere Partner</text><g><rect x="24" y="72" width="84" height="30" rx="3" fill="#fff"/><text x="66.0" y="90.24" textAnchor="middle" fontWeight="800" fontSize="9" fill="#1d6b34">DEINE MARKE</text></g><rect x="118" y="72" width="84" height="30" rx="3" fill="#2c2c2c"/><rect x="212" y="72" width="84" height="30" rx="3" fill="#2c2c2c"/><rect x="24" y="112" width="84" height="30" rx="3" fill="#2c2c2c"/><rect x="118" y="112" width="84" height="30" rx="3" fill="#2c2c2c"/><rect x="212" y="112" width="84" height="30" rx="3" fill="#2c2c2c"/></>;

export function AdScene({ kind, label }: { kind: string; label: string }) {
  const id = useId(); // eigene Farbverläufe je Bild, sonst fehlen sie, sobald das erste Bild eingeklappt ist
  return (
    <svg viewBox="0 0 320 180" className="block w-full" role="img" aria-label={label}>
      {kind === "web" ? web : <>{track(`${id}-himmel`, `${id}-bahn`)}{OVERLAY[kind]}</>}
    </svg>
  );
}
