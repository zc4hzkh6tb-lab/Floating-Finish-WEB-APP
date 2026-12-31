/** Gezeichnete Motive für die Startseite, solange es keine eigenen Fotos gibt. Farben folgen der Akzentfarbe. */

const DARK = "#0b0a09";
const STEEL = "#1d1a17";

/** Pulling-Traktor mit Bremswagen, Fahrtrichtung links. Alle Maße beziehen sich auf 1600 × 900. */
function Track({ id }: { id: string }) {
  const url = (n: string) => `url(#${id}-${n})`;
  const rim = { stroke: "var(--ff-accent)", strokeOpacity: 0.75, strokeWidth: 3, strokeLinejoin: "round" as const };
  return (
    <>
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0a0a0a" /><stop offset=".6" stopColor="#17110b" /><stop offset="1" stopColor="#3a2614" /></linearGradient>
        <linearGradient id={`${id}-clay`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4d331c" /><stop offset=".35" stopColor="#251810" /><stop offset="1" stopColor="#0a0a0a" /></linearGradient>
        <radialGradient id={`${id}-glow`}><stop offset="0" stopColor="var(--ff-accent)" stopOpacity=".75" /><stop offset=".35" stopColor="var(--ff-accent)" stopOpacity=".22" /><stop offset="1" stopColor="var(--ff-accent)" stopOpacity="0" /></radialGradient>
        <radialGradient id={`${id}-lamp`}><stop offset="0" stopColor="#fff" stopOpacity=".95" /><stop offset=".12" stopColor="#ffe9c4" stopOpacity=".5" /><stop offset="1" stopColor="#ffe9c4" stopOpacity="0" /></radialGradient>
        <radialGradient id={`${id}-dust`}><stop offset="0" stopColor="#d8a565" stopOpacity=".5" /><stop offset="1" stopColor="#d8a565" stopOpacity="0" /></radialGradient>
        <linearGradient id={`${id}-fire`} x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#fff3d6" /><stop offset=".3" stopColor="var(--ff-accent)" /><stop offset="1" stopColor="#d9390b" stopOpacity="0" /></linearGradient>
        <linearGradient id={`${id}-hood`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--ff-accent)" /><stop offset=".55" stopColor="var(--ff-accent)" stopOpacity=".75" /><stop offset="1" stopColor="#5b3205" /></linearGradient>
      </defs>
      <rect width="1600" height="900" fill={url("sky")} />
      <ellipse cx="1130" cy="640" rx="760" ry="420" fill={url("glow")} />
      {/* Flutlicht */}
      {[[610, 250], [930, 205], [1480, 225]].map(([x, y]) => (
        <g key={x}>
          <path d={`M${x} ${y + 10}V690`} stroke={DARK} strokeWidth="8" />
          <rect x={x - 46} y={y - 18} width="92" height="34" rx="4" fill={DARK} />
          {[-32, -11, 11, 32].map((d) => <circle key={d} cx={x + d} cy={y} r="8" fill="#fff6e2" />)}
          <circle cx={x} cy={y} r="230" fill={url("lamp")} />
        </g>
      ))}
      {/* Zuschauer am Wall */}
      <path d={`M0 706V668Q300 650 620 652T1200 640T1600 646V706Z`} fill="#120d09" />
      {Array.from({ length: 96 }, (_, i) => <circle key={i} cx={i * 17 + ((i * 7) % 9)} cy={653 - ((i * 13) % 11) - (i > 34 ? 8 : 0)} r={6.5 + ((i * 5) % 3)} fill="#120d09" />)}
      {/* Bahn mit Weitenmarken */}
      <rect y="700" width="1600" height="200" fill={url("clay")} />
      {[120, 420, 720, 1020, 1320].map((x) => <path key={x} d={`M${x + 40} 703L${x - 60} 900`} stroke="#fff" strokeOpacity=".22" strokeWidth="7" />)}
      <path d="M0 703H1600" stroke="var(--ff-accent)" strokeOpacity=".35" strokeWidth="2" />
      {/* Bremswagen */}
      <ellipse cx="1430" cy="764" rx="300" ry="16" fill="#000" opacity=".55" />
      <g fill={STEEL} {...rim}>
        <path d="M1316 742L1340 700H1600V742Z" />
        <path d="M1352 700L1380 560H1396L1392 700ZM1392 612L1600 648V664L1392 632Z" />
        <rect x="1424" y="560" width="142" height="86" rx="5" />
        <path d="M1460 560V646M1495 560V646M1530 560V646" />
      </g>
      <path d="M1252 676L1330 716" stroke="#c9bba8" strokeWidth="7" strokeDasharray="13 5" />
      {/* Staub und Erdklumpen */}
      {[[1240, 716, 170, 74], [1330, 690, 150, 90], [1160, 742, 230, 40], [1430, 730, 160, 60]].map(([x, y, a, b]) => <ellipse key={x} cx={x} cy={y} rx={a} ry={b} fill={url("dust")} />)}
      {[[1262, 620, 9], [1290, 652, 7], [1302, 588, 6], [1330, 634, 9], [1284, 566, 5], [1352, 596, 5], [1248, 672, 8], [1318, 676, 6], [1376, 652, 5]].map(([x, y, r]) => <path key={`${x}`} d={`M${x - r} ${y}l${r} ${-r}l${r} ${r * 0.7}l${-r * 0.8} ${r}z`} fill="#5a3b20" />)}
      {/* Traktor, Vorderachse in der Luft */}
      <g transform="rotate(8 1130 628)">
        {[846, 882, 918, 954].map((x, i) => (
          <g key={x}>
            <path d={`M${x - 9} 470Q${x - 24} 425 ${x + 4} ${372 - (i % 2) * 26}Q${x + 2} 415 ${x + 20} 428Q${x + 22} 452 ${x + 9} 470Z`} fill={url("fire")} />
            <path d={`M${x - 7} 540L${x - 9} 466H${x + 9}L${x + 7} 540Z`} fill="#8d8175" stroke={DARK} strokeWidth="2" />
          </g>
        ))}
        <path d="M790 606H1130V648H1010L980 636H840L800 648Z" fill={STEEL} {...rim} />
        <path d="M836 566H990V622H836Z" fill="#2c2622" stroke={DARK} strokeWidth="3" />
        {[852, 888, 924, 960].map((x) => <rect key={x} x={x} y="576" width="20" height="36" rx="3" fill="#645a50" />)}
        <path d="M742 572Q742 530 790 526L1040 516L1066 600H1000L992 566H838L830 606H760Q744 600 742 572Z" fill={url("hood")} stroke={DARK} strokeWidth="3" />
        <path d="M752 556L1046 540" stroke="#fff" strokeOpacity=".55" strokeWidth="5" />
        {/* Überrollbügel, Fahrer */}
        <path d="M1052 604L1064 414Q1066 404 1078 404H1150Q1162 404 1166 416L1196 560" fill="none" stroke={DARK} strokeWidth="17" />
        <path d="M1052 604L1064 414Q1066 404 1078 404H1150Q1162 404 1166 416L1196 560" fill="none" stroke="#b9ab99" strokeWidth="8" />
        <path d="M1084 560Q1080 494 1108 488H1130Q1154 494 1152 560Z" fill="#34302c" stroke={DARK} strokeWidth="3" />
        <path d="M1094 506L1046 530" stroke="#34302c" strokeWidth="16" strokeLinecap="round" />
        <circle cx="1112" cy="462" r="26" fill="#f1ece5" stroke={DARK} strokeWidth="3" />
        <path d="M1087 456Q1092 446 1112 448V468H1088Z" fill={DARK} />
        {/* Vorderrad */}
        <circle cx="806" cy="654" r="42" fill={DARK} {...rim} />
        <circle cx="806" cy="654" r="20" fill="#cfc4b6" stroke={DARK} strokeWidth="4" />
        <circle cx="806" cy="654" r="6" fill={DARK} />
      </g>
      {/* Hinterrad mit Stollen */}
      <circle cx="1130" cy="628" r="116" fill="none" stroke={DARK} strokeWidth="22" strokeDasharray="20 12" />
      <circle cx="1130" cy="628" r="110" fill={DARK} {...rim} />
      <circle cx="1130" cy="628" r="90" fill="none" stroke="#332c26" strokeWidth="16" strokeDasharray="8 14" />
      <circle cx="1130" cy="628" r="56" fill="#cfc4b6" stroke={DARK} strokeWidth="6" />
      <circle cx="1130" cy="628" r="38" fill="#8d8175" />
      {Array.from({ length: 8 }, (_, i) => <circle key={i} cx={1130 + 27 * Math.cos((i * Math.PI) / 4)} cy={Math.round((628 + 27 * Math.sin((i * Math.PI) / 4)) * 10) / 10} r="4" fill={DARK} />)}
      <circle cx="1130" cy="628" r="11" fill="var(--ff-accent)" stroke={DARK} strokeWidth="4" />
      <path d="M1150 676H1256V688H1150Z" fill={STEEL} />
    </>
  );
}

/** Titelmotiv über die ganze Breite */
export function TrackScene({ id }: { id: string }) {
  return <svg viewBox="0 0 1600 900" preserveAspectRatio="xMaxYMax slice" aria-hidden className="absolute inset-0 h-full w-full"><Track id={id} /></svg>;
}

const SHOTS: [label: string, viewBox: string][] = [
  ["Führungskamera", "560 300 1040 585"],
  ["Start", "1010 470 400 225"],
  ["Bremswagen", "1230 500 370 208"],
  ["Fahrer", "980 360 270 152"],
  ["Mobil", "700 440 420 236"],
  ["Bahn", "0 480 640 360"],
];

/** Regieplatz: dieselbe Szene aus sechs Blickwinkeln */
export function ControlRoom({ id }: { id: string }) {
  const tiles = [[20, 20, 560, 315], [600, 20, 380, 213], [600, 253, 380, 213], [20, 355, 180, 111], [210, 355, 180, 111], [400, 355, 180, 111]];
  return (
    <svg viewBox="0 0 1000 560" role="img" aria-label="Zeichnung: Bildregie mit sechs Kamerabildern" className="w-full rounded-xl">
      <defs><symbol id={`${id}-shot`} viewBox="0 0 1600 900"><Track id={id} /></symbol></defs>
      <rect width="1000" height="560" fill="#131211" />
      {tiles.map(([x, y, w, h], i) => (
        <g key={i}>
          <svg x={x} y={y} width={w} height={h} viewBox={SHOTS[i][1]} preserveAspectRatio="xMidYMid slice"><use href={`#${id}-shot`} width="1600" height="900" /></svg>
          <rect x={x} y={y} width={w} height={h} fill="none" stroke={i === 0 ? "var(--ff-accent)" : "#3b3733"} strokeWidth={i === 0 ? 5 : 2} />
          <rect x={x + 8} y={y + h - 32} width={SHOTS[i][0].length * 9.4 + 18} height="24" rx="3" fill="#000" fillOpacity=".75" />
          <text x={x + 17} y={y + h - 15} fontSize="16" fill="#fff">{SHOTS[i][0]}</text>
        </g>
      ))}
      {/* Bildmischer */}
      {Array.from({ length: 16 }, (_, i) => <rect key={i} x={20 + i * 44} y="492" width="34" height="26" rx="4" fill={i === 0 ? "var(--ff-accent)" : i === 3 ? "#4d7c4f" : "#2b2826"} />)}
      {Array.from({ length: 16 }, (_, i) => <rect key={i} x={20 + i * 44} y="526" width="34" height="14" rx="3" fill="#221f1d" />)}
      {[760, 820, 880, 940].map((x, i) => <g key={x}><rect x={x} y="490" width="6" height="52" rx="3" fill="#2b2826" /><rect x={x - 11} y={[498, 516, 506, 524][i]} width="28" height="12" rx="3" fill="#8d8175" /></g>)}
    </svg>
  );
}

/** Symbole für Kacheln, Strichzeichnungen in 24 × 24 */
export const ICON_PATHS: Record<string, string> = {
  led: "M3 4h18v11H3zM7 15v5M17 15v5M4 20h6M14 20h6M7 8h5M7 11h8",
  kamera: "M3 7h11v10H3zM14 11l7-4v10l-7-4M6 4h5",
  mikro: "M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3M8 21h8",
  grafik: "M3 4h18v14H3zM6 14h7M6 11h4M17 14V8M14.5 21h-5",
  clip: "M4 5h16v14H4zM10 9l5 3-5 3zM4 8h2M4 12h2M4 16h2M18 8h2M18 12h2M18 16h2",
  handy: "M7 3h10v18H7zM11 18h2M10 7h4v5h-4z",
  regie: "M3 4h8v6H3zM13 4h8v6h-8zM4 14v6M9 14v6M14 14v6M19 14v6M2.5 17h3M7.500 15.500h3M12.500 18h3M17.500 16h3",
  ton: "M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4",
  technik: "M14.500 6.500a4 4 0 0 1 5-3l-2.500 2.500 1 2 2 1 2.500-2.500a4 4 0 0 1-5.500 4.500L8 20a2.100 2.100 0 0 1-3-3l9-9z",
};
export const Icon = ({ name }: { name: string }) => (ICON_PATHS[name] ? <svg viewBox="0 0 24 24" aria-hidden className="size-8 text-amber-400" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={ICON_PATHS[name]} /></svg> : null);
