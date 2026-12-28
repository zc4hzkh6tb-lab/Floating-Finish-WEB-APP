import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const series = [
  ["DTTO", "DTTO"],
  ["NTTM", "NTTM"],
  ["ETPC", "ETPC"],
  ["GP", "GP (Gardenpulling)"],
  ["ATPI", "ATPI (Italien)"],
];

const categories: [string, string, "LED" | "KAMERA" | "ADDON" | "SONSTIGES"][] = [
  ["LED", "LED-Wand", "LED"],
  ["KAMERA", "Zusätzliche Kameras", "KAMERA"],
];

// [code, name, category, isLedWall]
const addons: [string, string, string, boolean][] = [
  ["LED_WALL", "LED-Wand", "LED", true],
  ["LED_STREAM", "Bespielung LED-Wand mit Stream", "LED", false],
  ["LED_STREAM_ADS", "Bespielung mit Stream und eigener Werbung", "LED", false],
  ["LED_OWN_MIX", "LED mit eigener Mischung", "LED", false],
  ["CAM_MOBILE_DRONE", "Mobilkamera & Drohne im Wechsel (eine Person)", "KAMERA", false],
  ["CAM_MOBILE_FULL", "Mobilkamera fulltime", "KAMERA", false],
  ["CAM_DRONE_FULL", "Drohne fulltime", "KAMERA", false],
  ["CAM_ERDWALL_MANNED", "Erdwallkamera bemannt", "KAMERA", false],
  ["PTZ_ERDWALL", "Zusätzliche PTZ am Erdwall", "KAMERA", false],
  ["PTZ_START", "Zusätzliche PTZ am Start", "KAMERA", false],
  ["PTZ_ANY", "PTZ an beliebiger Stelle", "KAMERA", false],
  ["CAM_LEAD_RAISED", "Höher gelegte Führungskamera", "KAMERA", false],
  ["CAM_CRANE", "Kamerakran", "KAMERA", false],
  ["CAM_ONBOARD", "Onboard-Aufnahmen", "KAMERA", false],
  ["CAM_SLED", "Bremswagenkamera", "KAMERA", false],
  ["CAM_FIXED", "Feste Perspektive (beliebig)", "KAMERA", false],
];

// PLATZHALTER – die echten Pakete besprechen wir noch
const packages = [
  { code: "BASIS", name: "Basis", description: "Platzhalter: kleiner Stream mit wenigen Perspektiven", priceCategory: "€", maxPerspectives: 2, maxSpeakers: 1, includedCameras: 2, included: [] as string[] },
  { code: "STANDARD", name: "Standard", description: "Platzhalter: typische VA mit mehreren Perspektiven", priceCategory: "€€", maxPerspectives: 4, maxSpeakers: 2, includedCameras: 3, included: ["PTZ_START"] },
  { code: "PREMIUM", name: "Premium", description: "Platzhalter: große VA, volle Abdeckung", priceCategory: "€€€", maxPerspectives: null, maxSpeakers: null, includedCameras: 4, included: ["PTZ_START", "PTZ_ERDWALL", "CAM_MOBILE_DRONE"] },
];

// BEISPIELE – im Backoffice unter Stammdaten anpassbar
const classes = ["3,5 t Standard", "3,5 t Sport", "4,5 t Standard", "4,5 t Sport", "6 t Sport", "8 t Sport", "Garden Pulling"];
const ledSizes = ["3 × 2 m", "4 × 2,5 m", "5 × 3 m", "6 × 3,5 m"];
const seriesColors: Record<string, string> = { DTTO: "#ef4444", NTTM: "#f97316", ETPC: "#3b82f6", GP: "#22c55e", ATPI: "#a855f7" };

// Startdaten nur anlegen, wenn die jeweilige Tabelle leer ist.
// So überschreibt ein neuer Deploy keine Änderungen aus dem Backoffice.
async function main() {
  if ((await prisma.series.count()) === 0) {
    for (const [i, [code, name]] of series.entries()) {
      await prisma.series.create({ data: { code, name, sortOrder: i, color: seriesColors[code] ?? "#f59e0b", note: "Zeitnahme über Serie hinterlegt" } });
    }
  }
  if ((await prisma.vehicleClass.count()) === 0) {
    await prisma.vehicleClass.createMany({ data: classes.map((name, i) => ({ name, sortOrder: i })) });
  }
  if ((await prisma.ledSize.count()) === 0) {
    await prisma.ledSize.createMany({ data: ledSizes.map((label, i) => ({ label, sortOrder: i })) });
  }
  if ((await prisma.addonCategory.count()) === 0) {
    for (const [i, [code, name, group]] of categories.entries()) {
      await prisma.addonCategory.create({ data: { code, name, group, sortOrder: i } });
    }
  }
  if ((await prisma.addon.count()) === 0) {
    for (const [i, [code, name, cat, isLedWall]] of addons.entries()) {
      const category = await prisma.addonCategory.findUniqueOrThrow({ where: { code: cat } });
      await prisma.addon.create({ data: { code, name, categoryId: category.id, isLedWall, sortOrder: i } });
    }
  }
  if ((await prisma.package.count()) === 0) {
    for (const [i, p] of packages.entries()) {
      const { included, ...data } = p;
      const pkg = await prisma.package.create({ data: { ...data, sortOrder: i } });
      for (const code of included) {
        const addon = await prisma.addon.findUnique({ where: { code } });
        if (addon) await prisma.packageAddon.create({ data: { packageId: pkg.id, addonId: addon.id } });
      }
    }
  }
  await seedV3();
}

// ---------- BEISPIELE Runde 3 (alles im Backoffice änderbar) ----------
async function once(key: string, fn: () => Promise<void>) {
  if (await prisma.setting.findUnique({ where: { key } })) return;
  await fn();
  await prisma.setting.create({ data: { key, value: new Date().toISOString() } });
}
async function ifEmpty(count: () => Promise<number>, fn: () => Promise<void>) {
  if ((await count()) === 0) await fn();
}

async function seedV3() {
  await once("seed_v3_addons", async () => {
    const extra: [string, string, "ADDON" | "SONSTIGES", [string, string, string, number][]][] = [
      ["STREAM_EXTRAS", "Stream-Extras", "ADDON", [
        ["GFX_SPONSOR", "Sponsoren- und Werbeeinblendungen", "ab 150 € / Tag", 150],
        ["GFX_RESULTS", "Live-Ergebnisse und Grafiken", "ab 200 € / Tag", 200],
        ["VOD_DOWNLOAD", "Aufzeichnung zum Download", "ab 100 € / Tag", 100],
        ["STREAM_SECOND", "Zweiter Streamkanal (z. B. YouTube und Facebook)", "ab 80 € / Tag", 80],
      ]],
      ["PERSONAL_EXTRAS", "Sprecher, Interviews & mehr", "SONSTIGES", [
        ["SPEAKER_EXTRA", "Zusätzlicher Sprecher", "ab 250 € / Tag", 250],
        ["INTERVIEWS", "Interviews im Fahrerlager", "ab 200 € / Tag", 200],
        ["HIGHLIGHT_CLIP", "Highlight-Clip nach der VA", "ab 300 €", 300],
        ["SOCIAL_MEDIA", "Social-Media-Betreuung vor Ort", "ab 250 € / Tag", 250],
      ]],
    ];
    const base = await prisma.addonCategory.count();
    for (const [i, [code, name, group, items]] of extra.entries()) {
      if (await prisma.addonCategory.findUnique({ where: { code } })) continue;
      const cat = await prisma.addonCategory.create({ data: { code, name, group, sortOrder: base + i } });
      for (const [j, [acode, aname, hint, price]] of items.entries()) {
        if (!(await prisma.addon.findUnique({ where: { code: acode } }))) await prisma.addon.create({ data: { code: acode, name: aname, priceHint: hint, price, categoryId: cat.id, sortOrder: 100 + j } });
      }
    }
    // Beispielpreise für bestehende Add-ons und Pakete (nur wo noch leer)
    const prices: Record<string, number> = { LED_WALL: 900, LED_STREAM: 150, LED_STREAM_ADS: 250, LED_OWN_MIX: 400, CAM_MOBILE_DRONE: 450, CAM_MOBILE_FULL: 350, CAM_DRONE_FULL: 450, CAM_ERDWALL_MANNED: 350, PTZ_ERDWALL: 180, PTZ_START: 180, PTZ_ANY: 200, CAM_LEAD_RAISED: 250, CAM_CRANE: 600, CAM_ONBOARD: 150, CAM_SLED: 200, CAM_FIXED: 150 };
    for (const [code, price] of Object.entries(prices)) await prisma.addon.updateMany({ where: { code, price: null }, data: { price } });
    for (const [code, price] of Object.entries({ BASIS: 1200, STANDARD: 2200, PREMIUM: 3500 })) await prisma.package.updateMany({ where: { code, price: null }, data: { price } });
  });

  await ifEmpty(() => prisma.ledPlayoutOption.count(), async () => {
    const opts: [string, string, string, string | null][] = [
      ["NONE", "Keine LED-Wand", "Es wird keine LED-Wand bespielt.", null],
      ["STREAM", "Bespielung mit dem Stream", "Auf der Wand läuft das Livebild, so wie es auch im Stream zu sehen ist.", "LED_STREAM"],
      ["STREAM_ADS", "Stream und eigene Werbung", "Livebild plus Ihre Sponsoren- und Werbeclips in den Pausen.", "LED_STREAM_ADS"],
      ["OWN_MIX", "Eigene Mischung für die Wand", "Ein eigenes Programm nur für die Zuschauer vor Ort, unabhängig vom Stream.", "LED_OWN_MIX"],
    ];
    for (const [i, [code, name, description, addonCode]] of opts.entries()) {
      const addon = addonCode ? await prisma.addon.findUnique({ where: { code: addonCode } }) : null;
      await prisma.ledPlayoutOption.create({ data: { code, name, description, addonId: addon?.id, sortOrder: i } });
    }
  });

  await ifEmpty(() => prisma.bookingRule.count(), async () => {
    const standard = await prisma.package.findUnique({ where: { code: "STANDARD" } });
    await prisma.bookingRule.create({ data: { name: "DTTO braucht mindestens Standard", type: "MIN_PACKAGE", seriesCodes: ["DTTO"], matchAll: false, packageId: standard?.id, message: "Für Läufe der DTTO ist mindestens das Paket Standard nötig.", sortOrder: 0 } });
    await prisma.bookingRule.create({ data: { name: "DTTO + NTTM + ETPC nur mit eigenem Angebot", type: "CUSTOM_OFFER", seriesCodes: ["DTTO", "NTTM", "ETPC"], matchAll: true, message: "DTTO, NTTM und ETPC an einer Veranstaltung übersteigen unsere größte Anlage. Dafür erstellen wir ein eigenes Angebot.", sortOrder: 1 } });
  });

  await ifEmpty(() => prisma.qualification.count(), async () => {
    await prisma.qualification.createMany({ data: ["Drohnenführerschein A1/A3", "Drohnenführerschein A2", "Elektrofachkraft", "Erste Hilfe", "Bildmischung", "Kommentator", "Arbeiten in der Höhe"].map((name, i) => ({ name, sortOrder: i })) });
  });
  await ifEmpty(() => prisma.licenseClass.count(), async () => {
    await prisma.licenseClass.createMany({ data: ["B", "BE", "C1", "C1E", "C", "CE"].map((name, i) => ({ name, sortOrder: i })) });
  });
  await ifEmpty(() => prisma.position.count(), async () => {
    await prisma.position.createMany({ data: ["Regie", "Bildmischer", "Kamera", "Kamera Erdwall", "Drohnenpilot", "Sprecher", "Streaming-Technik", "LED-Technik", "Auf- und Abbau"].map((name, i) => ({ name, sortOrder: i })) });
  });

  await ifEmpty(() => prisma.article.count(), async () => {
    const cats = ["Kameras", "Stative & Halterungen", "Regie & Bildmischer", "Audio", "Netzwerk & Streaming", "Kabel", "Strom", "LED-Wand", "Transport"];
    const catId: Record<string, string> = {};
    for (const [i, name] of cats.entries()) catId[name] = ((await prisma.articleCategory.findFirst({ where: { name, parentId: null } })) ?? (await prisma.articleCategory.create({ data: { name, sortOrder: i } }))).id;
    // [Name, Kategorie, Art, Bestand, Kunde sieht, Lagerort]
    const arts: [string, string, "GERAET" | "ZUBEHOER" | "KABEL" | "VERBRAUCH", number, boolean, string][] = [
      ["PTZ-Kamera (Beispiel)", "Kameras", "GERAET", 6, true, "Regal A1"],
      ["Kamera bemannt mit Teleobjektiv (Beispiel)", "Kameras", "GERAET", 3, true, "Regal A2"],
      ["Drohne mit Kamera (Beispiel)", "Kameras", "GERAET", 1, true, "Case D1"],
      ["Actioncam Onboard (Beispiel)", "Kameras", "GERAET", 4, true, "Regal A3"],
      ["Videostativ", "Stative & Halterungen", "ZUBEHOER", 6, false, "Regal B1"],
      ["Mast für Führungskamera", "Stative & Halterungen", "ZUBEHOER", 1, false, "Halle"],
      ["Bildmischer (Beispiel)", "Regie & Bildmischer", "GERAET", 2, true, "Regiecase 1"],
      ["Regie-Monitor", "Regie & Bildmischer", "GERAET", 4, false, "Regiecase 1"],
      ["Grafik-Notebook", "Regie & Bildmischer", "GERAET", 2, false, "Regiecase 2"],
      ["Kommentatoren-Headset", "Audio", "GERAET", 4, true, "Audiocase"],
      ["Audiomischpult", "Audio", "GERAET", 1, false, "Audiocase"],
      ["Streaming-Encoder", "Netzwerk & Streaming", "GERAET", 2, false, "Regiecase 2"],
      ["Mobilfunk-Bonding-Router", "Netzwerk & Streaming", "GERAET", 2, true, "Netzwerkcase"],
      ["Satelliten-Internet (Beispiel)", "Netzwerk & Streaming", "GERAET", 1, true, "Netzwerkcase"],
      ["SDI-Kabel 50 m", "Kabel", "KABEL", 20, false, "Kabelwand"],
      ["SDI-Kabel 100 m", "Kabel", "KABEL", 10, false, "Kabelwand"],
      ["Netzwerkkabel 100 m", "Kabel", "KABEL", 10, false, "Kabelwand"],
      ["BNC-Adapter-Set", "Kabel", "ZUBEHOER", 5, false, "Kleinteile"],
      ["Stromkabel 25 m", "Strom", "KABEL", 15, false, "Kabelwand"],
      ["Stromverteiler", "Strom", "GERAET", 4, false, "Halle"],
      ["LED-Wand 4 × 2,5 m (Beispiel)", "LED-Wand", "GERAET", 1, true, "Anhänger"],
      ["LED-Prozessor", "LED-Wand", "GERAET", 2, false, "LED-Case"],
      ["Ballast / Ständerung LED", "LED-Wand", "ZUBEHOER", 1, false, "Anhänger"],
      ["Transportcase groß", "Transport", "ZUBEHOER", 6, false, "Halle"],
      ["Gaffa-Tape", "Transport", "VERBRAUCH", 20, false, "Kleinteile"],
    ];
    const id: Record<string, string> = {};
    for (const [name, cat, kind, quantity, customerVisible, storage] of arts) id[name] = (await prisma.article.create({ data: { name, categoryId: catId[cat], kind, quantity, customerVisible, storage } })).id;
    const rigs: [string, string, string, [string, number][]][] = [
      ["Anlage klein", "BASIS", "Kompakte Regie mit zwei Perspektiven und einem Sprecherplatz.", [["PTZ-Kamera (Beispiel)", 2], ["Bildmischer (Beispiel)", 1], ["Kommentatoren-Headset", 1], ["Streaming-Encoder", 1], ["Mobilfunk-Bonding-Router", 1], ["SDI-Kabel 100 m", 2], ["Netzwerkkabel 100 m", 1], ["Stromkabel 25 m", 3], ["Stromverteiler", 1], ["Regie-Monitor", 1], ["Videostativ", 2], ["BNC-Adapter-Set", 1]]],
      ["Anlage mittel", "STANDARD", "Regie mit bis zu vier Perspektiven, zwei Sprecherplätzen und Grafik.", [["PTZ-Kamera (Beispiel)", 3], ["Kamera bemannt mit Teleobjektiv (Beispiel)", 1], ["Bildmischer (Beispiel)", 1], ["Grafik-Notebook", 1], ["Kommentatoren-Headset", 2], ["Streaming-Encoder", 1], ["Mobilfunk-Bonding-Router", 1], ["SDI-Kabel 100 m", 4], ["Netzwerkkabel 100 m", 2], ["Stromkabel 25 m", 5], ["Stromverteiler", 2], ["Regie-Monitor", 2], ["Videostativ", 4], ["BNC-Adapter-Set", 1]]],
      ["Anlage groß", "PREMIUM", "Volle Abdeckung mit bemannten Kameras, Drohne und Grafik.", [["PTZ-Kamera (Beispiel)", 4], ["Kamera bemannt mit Teleobjektiv (Beispiel)", 2], ["Drohne mit Kamera (Beispiel)", 1], ["Bildmischer (Beispiel)", 1], ["Grafik-Notebook", 1], ["Kommentatoren-Headset", 3], ["Audiomischpult", 1], ["Streaming-Encoder", 2], ["Mobilfunk-Bonding-Router", 1], ["Satelliten-Internet (Beispiel)", 1], ["SDI-Kabel 100 m", 6], ["SDI-Kabel 50 m", 4], ["Netzwerkkabel 100 m", 3], ["Stromkabel 25 m", 8], ["Stromverteiler", 3], ["Regie-Monitor", 3], ["Videostativ", 6], ["Mast für Führungskamera", 1], ["BNC-Adapter-Set", 2]]],
    ];
    for (const [i, [name, pkgCode, text, items]] of rigs.entries()) {
      const rig = await prisma.rig.create({ data: { name, customerDescription: text, sortOrder: i, items: { create: items.map(([a, quantity]) => ({ articleId: id[a], quantity, customerVisible: arts.find((x) => x[0] === a)![4] })) } } });
      await prisma.package.updateMany({ where: { code: pkgCode, rigId: null }, data: { rigId: rig.id } });
    }
    // PTZ-Kameras gehen nicht mit der mittleren Anlage
    const mittel = await prisma.rig.findFirst({ where: { name: "Anlage mittel" } });
    const ptz = await prisma.addon.findMany({ where: { code: { startsWith: "PTZ_" } } });
    if (mittel) await prisma.rigExcludedAddon.createMany({ data: ptz.map((a) => ({ rigId: mittel.id, addonId: a.id })), skipDuplicates: true });
    const addonMat: Record<string, [string, number][]> = {
      PTZ_START: [["PTZ-Kamera (Beispiel)", 1], ["SDI-Kabel 100 m", 1], ["Stromkabel 25 m", 1]],
      PTZ_ERDWALL: [["PTZ-Kamera (Beispiel)", 1], ["SDI-Kabel 100 m", 2], ["Stromkabel 25 m", 1]],
      CAM_DRONE_FULL: [["Drohne mit Kamera (Beispiel)", 1]],
      CAM_ONBOARD: [["Actioncam Onboard (Beispiel)", 2]],
      LED_WALL: [["LED-Wand 4 × 2,5 m (Beispiel)", 1], ["LED-Prozessor", 1], ["Ballast / Ständerung LED", 1], ["Stromkabel 25 m", 2], ["SDI-Kabel 100 m", 1]],
      SPEAKER_EXTRA: [["Kommentatoren-Headset", 1]],
    };
    for (const [code, items] of Object.entries(addonMat)) {
      const addon = await prisma.addon.findUnique({ where: { code } });
      if (addon) await prisma.addonArticle.createMany({ data: items.map(([a, quantity]) => ({ addonId: addon.id, articleId: id[a], quantity, customerVisible: arts.find((x) => x[0] === a)![4] })) });
    }
  });

  await ifEmpty(() => prisma.organizer.count(), async () => {
    await prisma.organizer.create({ data: { name: "Beispiel Pulling Team e.V.", contactName: "Max Beispiel", email: "kontakt@example.com", phone: "+49 000 000000", street: "Vereinsweg 1", zip: "12345", city: "Musterdorf", country: "Deutschland", notes: "Beispieldatensatz – bitte ändern oder löschen." } });
  });
  await ifEmpty(() => prisma.location.count(), async () => {
    await prisma.location.create({ data: { name: "Beispiel-Pullingbahn Musterdorf", street: "Am Festplatz 1", zip: "12345", city: "Musterdorf", country: "Deutschland", power: "2 × 32 A CEE am Regieplatz, 16 A an der Bahn (Beispiel)", internet: "Kein Festnetz, gute LTE-Abdeckung (Beispiel)", trackInfo: "Bahn 100 m, Erdwall rechts, Regieplatz hinter dem Ziel (Beispiel)", notes: "Beispieldatensatz – bitte ändern oder löschen." } });
  });

  await once("seed_v4_symbols", async () => {
    // [Name, Zeichnung, Kürzel, Farbe, Art] – Kameras teilen sich das Kürzel K → K1, K2 …
    const syms: [string, string, string | null, string, string][] = [
      ["Kamera bemannt", "CAM_MANNED", "K", "#dc2626", "POINT"],
      ["Kamera fest", "CAM_FIXED", "K", "#ea580c", "POINT"],
      ["PTZ-Kamera", "CAM_PTZ", "K", "#d97706", "POINT"],
      ["Mobile Kamera", "CAM_MOBILE", "K", "#e11d48", "POINT"],
      ["Actioncam", "CAM_ACTION", "AC", "#c026d3", "POINT"],
      ["Onboard / Bremswagenkamera", "CAM_ONBOARD", "AC", "#9333ea", "POINT"],
      ["Drohne", "DRONE", "D", "#7c3aed", "POINT"],
      ["Regie", "REGIE", null, "#0284c7", "POINT"],
      ["Bildmischer", "MIXER", null, "#0369a1", "POINT"],
      ["Monitor", "MONITOR", "MON", "#0891b2", "POINT"],
      ["Streaming / Encoder", "ENCODER", null, "#0e7490", "POINT"],
      ["Intercom / Kommando", "INTERCOM", "IC", "#155e75", "POINT"],
      ["Mikrofon", "MIC", "M", "#059669", "POINT"],
      ["Funkmikrofon", "MIC_WIRELESS", "M", "#047857", "POINT"],
      ["Sprecher / Headset", "HEADSET", "SP", "#0d9488", "POINT"],
      ["Funkempfänger", "RX", "FE", "#15803d", "POINT"],
      ["Stagebox", "STAGEBOX", "SB", "#4d7c0f", "POINT"],
      ["Audiomischpult", "AUDIO_MIXER", null, "#166534", "POINT"],
      ["Lautsprecher / PA", "SPEAKER", "LS", "#65a30d", "POINT"],
      ["LED-Wand", "LED_WALL", "LED", "#ca8a04", "POINT"],
      ["Internet / Router", "ROUTER", null, "#16a34a", "POINT"],
      ["Strom", "POWER", null, "#b91c1c", "POINT"],
      ["Stromverteiler", "DISTRIBUTOR", "SV", "#991b1b", "POINT"],
      ["Start / Ziel", "FLAG", null, "#404040", "POINT"],
      ["Bremswagen", "SLED", null, "#525252", "POINT"],
      ["SDI-Kabel", "GENERIC", null, "#2563eb", "LINE"],
      ["Netzwerkkabel", "GENERIC", null, "#16a34a", "LINE"],
      ["Stromkabel", "GENERIC", null, "#dc2626", "LINE"],
      ["Audiokabel", "GENERIC", null, "#9333ea", "LINE"],
      ["Bahn / Absperrung", "GENERIC", null, "#737373", "LINE"],
    ];
    for (const [i, [name, shape, prefix, color, kind]] of syms.entries()) {
      const existing = await prisma.planSymbol.findFirst({ where: { name } });
      if (existing) {
        if (existing.shape === "GENERIC" && kind === "POINT") await prisma.planSymbol.update({ where: { id: existing.id }, data: { shape, prefix: existing.prefix ?? prefix } });
        await prisma.planSymbol.update({ where: { id: existing.id }, data: { sortOrder: i } });
      } else await prisma.planSymbol.create({ data: { name, shape, prefix, color, kind, sortOrder: i } });
    }
  });

  await ifEmpty(() => prisma.checklistTemplate.count(), async () => {
    await prisma.checklistTemplate.createMany({
      data: [
        { name: "Vor der Abfahrt", auto: true, sortOrder: 0, items: ["Materialliste gepackt und abgehakt", "Akkus geladen", "Drohnen-Genehmigung geprüft", "Stream-Zugang beim Veranstalter getestet", "Fahrzeug getankt und Anhänger geprüft"] },
        { name: "Aufbau vor Ort", auto: true, sortOrder: 1, items: ["Regieplatz und Strom mit Veranstalter abgestimmt", "Kabelwege gesichert", "Kameras aufgebaut und ausgerichtet", "Internet-Speedtest gemacht", "Testlauf Stream (privat)", "Sprecherplatz getestet", "LED-Wand angeschlossen und getestet"] },
        { name: "Abbau", auto: true, sortOrder: 2, items: ["Stream beendet und Aufzeichnung gesichert", "Alle Kabel eingesammelt", "Material vollständig nach Liste", "Schäden notiert"] },
      ],
    });
  });

  await ifEmpty(() => prisma.chatChannel.count({ where: { bookingId: null } }), async () => {
    await prisma.chatChannel.create({ data: { name: "Allgemein" } });
  });

  await ifEmpty(() => prisma.crewTeam.count(), async () => {
    await prisma.crewTeam.createMany({
      data: [
        { name: "Team Süd (große Anlage)", color: "#f59e0b", base: "Beispielstandort Süd", sortOrder: 0, notes: "Beispiel – bitte anpassen. Intern, Kunden sehen Teams nie." },
        { name: "Team Nord", color: "#0ea5e9", base: "Beispielstandort Nord", sortOrder: 1, notes: "Beispiel – bitte anpassen." },
      ],
    });
  });

  await once("seed_v5_plan", async () => {
    // Neue Symbole und Kabelarten; vorhandene gleichnamige werden nur ergänzt
    const rename: [string, string][] = [["Stromkabel", "Strom Schuko"], ["Audiokabel", "XLR-Kabel"]];
    for (const [a, b] of rename) {
      const old = await prisma.planSymbol.findFirst({ where: { name: a } });
      if (old && !(await prisma.planSymbol.findFirst({ where: { name: b } }))) await prisma.planSymbol.update({ where: { id: old.id }, data: { name: b } });
    }
    const max = (await prisma.planSymbol.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? 0;
    // [Name, Zeichnung, Kürzel, Farbe, Art, Linienart]
    const syms: [string, string, string | null, string, string, string][] = [
      ["Videobahnkiste / Video-Stagebox", "VIDEO_BOX", "VB", "#1d4ed8", "POINT", "solid"],
      ["Laserwagen", "LASER", null, "#be123c", "POINT", "solid"],
      ["Erdwall", "EARTH_WALL", null, "#57534e", "POINT", "solid"],
      ["Glasfaser", "GENERIC", null, "#f59e0b", "LINE", "dashdot"],
      ["HDMI-Kabel", "GENERIC", null, "#111827", "LINE", "solid"],
      ["SDI-Kabel", "GENERIC", null, "#2563eb", "LINE", "solid"],
      ["Netzwerkkabel", "GENERIC", null, "#16a34a", "LINE", "dashed"],
      ["Strom Schuko", "GENERIC", null, "#6b7280", "LINE", "solid"],
      ["Strom CEE 16 A", "GENERIC", null, "#0ea5e9", "LINE", "dashed"],
      ["Strom CEE 32 A", "GENERIC", null, "#dc2626", "LINE", "dashed"],
      ["XLR-Kabel", "GENERIC", null, "#9333ea", "LINE", "dotted"],
    ];
    for (const [i, [name, shape, prefix, color, kind, lineStyle]] of syms.entries()) {
      const ex = await prisma.planSymbol.findFirst({ where: { name } });
      if (ex) await prisma.planSymbol.update({ where: { id: ex.id }, data: { lineStyle } });
      else await prisma.planSymbol.create({ data: { name, shape, prefix, color, kind, lineStyle, sortOrder: max + 1 + i } });
    }
    // Beispiel-Sets
    if ((await prisma.planSymbolSet.count()) === 0) {
      const all = await prisma.planSymbol.findMany({ where: { active: true } });
      const teams = await prisma.crewTeam.findMany({ orderBy: { sortOrder: "asc" } });
      const small = new Set(["Kamera bemannt", "Kamera fest", "Regie", "Bildmischer", "Streaming / Encoder", "Sprecher / Headset", "Internet / Router", "Strom Schuko", "SDI-Kabel", "HDMI-Kabel", "Netzwerkkabel", "XLR-Kabel", "Laserwagen", "Erdwall", "Bremswagen"]);
      await prisma.planSymbolSet.create({ data: { name: "Große Anlage", sortOrder: 0, teamId: teams[0]?.id ?? null, symbols: { connect: all.map((x) => ({ id: x.id })) } } });
      await prisma.planSymbolSet.create({ data: { name: "Kleine Anlage", sortOrder: 1, teamId: teams[1]?.id ?? null, symbols: { connect: all.filter((x) => small.has(x.name)).map((x) => ({ id: x.id })) } } });
    }
  });

  await once("seed_v6_artikel", async () => {
    // Kategoriebaum mit Nummernkreisen. Bestehende Kategorien werden ergänzt, nichts gelöscht.
    type Node = [string, number, number, Node[]?];
    const tree: Node[] = [
      ["Kameras", 1000, 1499],
      ["Stative & Halterungen", 1500, 1999],
      ["Regie & Bildmischer", 2000, 2999],
      ["Audio", 3000, 3999],
      ["Kabel", 4000, 4999, [
        ["Videokabel", 4100, 4399, [["SDI", 4100, 4199], ["HDMI", 4200, 4299], ["Glasfaser", 4300, 4399]]],
        ["Netzwerkkabel", 4400, 4499],
        ["Audiokabel", 4500, 4599, [["XLR", 4500, 4599]]],
        ["Adapter & Kleinteile", 4900, 4999],
      ]],
      ["Strom", 5000, 5999, [["Schuko", 5100, 5199], ["CEE 16 A", 5200, 5299], ["CEE 32 A", 5300, 5399], ["Verteiler", 5500, 5599]]],
      ["Netzwerk & Streaming", 6000, 6999],
      ["LED-Wand", 7000, 7999],
      ["Transport", 8000, 8999],
    ];
    const ids: Record<string, string> = {};
    const walk = async (nodes: Node[], parentId: string | null) => {
      for (const [i, [name, from, to, kids]] of nodes.entries()) {
        const ex = await prisma.articleCategory.findFirst({ where: { name, parentId } });
        const c = ex
          ? await prisma.articleCategory.update({ where: { id: ex.id }, data: { numberFrom: ex.numberFrom ?? from, numberTo: ex.numberTo ?? to } })
          : await prisma.articleCategory.create({ data: { name, parentId, numberFrom: from, numberTo: to, sortOrder: i } });
        ids[name] = c.id;
        if (kids) await walk(kids, c.id);
      }
    };
    await walk(tree, null);
    // vorhandene Beispielkabel einsortieren
    const move: [string, string][] = [["SDI-Kabel 50 m", "SDI"], ["SDI-Kabel 100 m", "SDI"], ["Netzwerkkabel 100 m", "Netzwerkkabel"], ["BNC-Adapter-Set", "Adapter & Kleinteile"], ["Stromkabel 25 m", "Schuko"], ["Stromverteiler", "Verteiler"]];
    for (const [a, c] of move) await prisma.article.updateMany({ where: { name: a }, data: { categoryId: ids[c] } });
    // Beispielkabel ergänzen: [Name, Kategorie, Bestand, Mietpreis/Tag]
    const cables: [string, string, number, number][] = [
      ["SDI-Kabel 2 m", "SDI", 30, 2], ["SDI-Kabel 5 m", "SDI", 20, 3], ["SDI-Kabel 10 m", "SDI", 15, 4], ["SDI-Kabel 25 m", "SDI", 10, 6],
      ["HDMI-Kabel 2 m", "HDMI", 20, 2], ["HDMI-Kabel 5 m", "HDMI", 10, 3], ["HDMI-Kabel 10 m", "HDMI", 6, 5],
      ["Glasfaser-Trommel 100 m", "Glasfaser", 4, 25], ["Glasfaser-Trommel 300 m", "Glasfaser", 2, 45],
      ["Netzwerkkabel Cat6 10 m", "Netzwerkkabel", 15, 2], ["Netzwerkkabel Cat6 25 m", "Netzwerkkabel", 10, 3], ["Netzwerkkabel Cat6 50 m", "Netzwerkkabel", 6, 5],
      ["XLR-Kabel 5 m", "XLR", 20, 2], ["XLR-Kabel 10 m", "XLR", 15, 2], ["XLR-Kabel 20 m", "XLR", 10, 3],
      ["Schuko-Verlängerung 5 m", "Schuko", 20, 1], ["Schuko-Verlängerung 10 m", "Schuko", 15, 2],
      ["CEE 16 A Verlängerung 10 m", "CEE 16 A", 10, 4], ["CEE 16 A Verlängerung 25 m", "CEE 16 A", 8, 6],
      ["CEE 32 A Verlängerung 25 m", "CEE 32 A", 6, 10], ["CEE 32 A Verlängerung 50 m", "CEE 32 A", 4, 15],
    ];
    for (const [name, cat, quantity, rentalPrice] of cables) {
      if (!(await prisma.article.findFirst({ where: { name } }))) await prisma.article.create({ data: { name, categoryId: ids[cat], kind: "KABEL", quantity, rentalPrice, storage: "Kabelwand" } });
    }
    // Artikelnummern aus dem Nummernkreis der Kategorie vergeben
    const cats = await prisma.articleCategory.findMany();
    const byId = new Map(cats.map((c) => [c.id, c]));
    const range = (id: string | null): [number, number] | null => {
      for (let c = id ? byId.get(id) : undefined; c; c = c.parentId ? byId.get(c.parentId) : undefined) if (c.numberFrom != null) return [c.numberFrom, c.numberTo ?? c.numberFrom + 999];
      return null;
    };
    const arts = await prisma.article.findMany({ orderBy: { createdAt: "asc" } });
    const used = new Set(arts.map((a) => Number(a.number)).filter((n) => Number.isFinite(n)));
    for (const a of arts) {
      if (a.number) continue;
      const r = range(a.categoryId) ?? [9000, 9998];
      let n = r[0];
      while (used.has(n) && n < r[1]) n++;
      used.add(n);
      await prisma.article.update({ where: { id: a.id }, data: { number: String(n) } });
    }
  });

  await ifEmpty(() => prisma.accessRole.count(), async () => {
    const r = (jobs: string, angebote: string, plaene: string, material: string, kontakte: string, personal: string, buchungstool: string, auswertungen: string, einstellungen: string) =>
      ({ jobs, angebote, einkauf: "NONE", plaene, material, kontakte, personal, buchungstool, auswertungen, einstellungen });
    await prisma.accessRole.createMany({
      data: [
        { name: "Produktionsleiter", sortOrder: 0, description: "Plant Jobs, Material und Pläne. Personal nur ansehen. (Beispiel)", perms: r("EDIT", "EDIT", "EDIT", "EDIT", "EDIT", "VIEW", "VIEW", "VIEW", "NONE") },
        { name: "Lager & Material", sortOrder: 1, description: "Pflegt Inventar und Anlagen, sieht Jobs und Pläne. (Beispiel)", perms: r("VIEW", "NONE", "VIEW", "EDIT", "NONE", "NONE", "NONE", "NONE", "NONE") },
        { name: "Büro", sortOrder: 2, description: "Anfragen, Angebote, Kunden. Buchungstool und Personal nur mit Genehmigung. (Beispiel)", perms: r("EDIT", "EDIT", "VIEW", "VIEW", "EDIT", "REQUEST", "REQUEST", "VIEW", "NONE") },
      ],
    });
  });
  await ifEmpty(() => prisma.supplier.count(), async () => {
    await prisma.supplier.create({ data: { name: "Beispiel Verleih GmbH", contactName: "Max Muster", email: "verleih@example.com", phone: "+49 000 111111", street: "Hallenweg 5", zip: "12345", city: "Musterstadt", country: "Deutschland", services: "Kameras, Objektive, Kabel, LED (Beispiel)" } });
  });
  await once("seed_v7_wartung", async () => {
    const day = (n: number) => { const d = new Date(); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
    const drone = await prisma.article.findFirst({ where: { name: { contains: "Drohne" } } });
    if (drone) await prisma.maintenanceTask.create({ data: { articleId: drone.id, name: "Akkus laden und Zellen prüfen (Beispiel)", intervalDays: 90, nextDue: day(-2) } });
    const dist = await prisma.article.findFirst({ where: { name: { contains: "Stromverteiler" } } });
    if (dist) await prisma.maintenanceTask.create({ data: { articleId: dist.id, name: "Elektroprüfung DGUV V3 (Beispiel)", intervalDays: 365, nextDue: day(40) } });
    const first = await prisma.checklistTemplate.findFirst({ orderBy: { sortOrder: "asc" } });
    if (first) await prisma.checklistTemplate.update({ where: { id: first.id }, data: { favorite: true } });
  });
  await once("seed_v8_karte", async () => {
    // Beispiel-Koordinaten für die Beispieldaten (fiktive Orte), damit die Karte nicht leer ist.
    const geo: [string, number, number][] = [
      ["musterdorf", 52.05, 8.0],
      ["am festplatz 1, 12345 musterdorf, deutschland", 52.05, 8.0],
      ["beispielstandort süd", 48.4, 10.0],
      ["beispielstandort nord", 53.4, 9.8],
      ["beispielort a (beispiel)", 51.0, 7.0],
      ["beispielort b (beispiel)", 50.0, 9.5],
      ["beispielort c (beispiel)", 52.5, 11.5],
    ];
    for (const [query, lat, lng] of geo) await prisma.geoCache.upsert({ where: { query }, create: { query, lat, lng }, update: {} });
    const dtto = await prisma.series.findUnique({ where: { code: "DTTO" } });
    const nttm = await prisma.series.findUnique({ where: { code: "NTTM" } });
    const y = new Date().getFullYear() + 1;
    const d = (m: number, day: number) => new Date(Date.UTC(y, m - 1, day));
    if (dtto) await prisma.seriesEvent.createMany({ data: [
      { seriesId: dtto.id, name: "DTTO Lauf 1 (Beispiel)", date: d(5, 15), endDate: d(5, 16), place: "Beispielort A (Beispiel)" },
      { seriesId: dtto.id, name: "DTTO Lauf 2 (Beispiel)", date: d(6, 12), place: "Musterdorf" },
      { seriesId: dtto.id, name: "DTTO Lauf 3 (Beispiel)", date: d(7, 3), endDate: d(7, 4), place: "Beispielort B (Beispiel)" },
    ] });
    if (nttm) await prisma.seriesEvent.createMany({ data: [{ seriesId: nttm.id, name: "NTTM Lauf (Beispiel)", date: d(8, 21), place: "Beispielort C (Beispiel)" }] });
  });
  await once("seed_v9_dispo", async () => {
    const cats = await prisma.articleCategory.findMany({ where: { name: { in: ["Kameras", "Kabel"] }, parentId: null } });
    for (const c of cats) await prisma.dispoBoard.create({ data: { name: c.name, categoryIds: [c.id], sortOrder: c.name === "Kameras" ? 0 : 1 } });
  });
  await once("seed_v10_teamapp", async () => {
    const kamera = await prisma.position.findUnique({ where: { name: "Kamera" } });
    if (kamera)
      await prisma.checklistTemplate.create({
        data: {
          name: "Kamera: Material & Übergabe (Beispiel)",
          positionId: kamera.id,
          sortOrder: 10,
          items: ["Kamera, Objektiv und Regenschutz übernommen", "Stativ mit Platte übernommen", "Akkus und Speicherkarten übernommen", "SDI-Kabel und Ersatzkabel übernommen", "Bildsignal, Tally und Intercom mit der Regie abgestimmt", "Standplatz und Kabelweg gesichert", "Material vollständig zurückgegeben, Schäden gemeldet"],
        },
      });
  });
  await once("seed_v11_bundle", async () => {
    const cat = await prisma.articleCategory.findFirst({ where: { name: "Kameras", parentId: null } });
    const find = (name: string) => prisma.article.findFirst({ where: { name: { startsWith: name } } });
    const [cam, tripod, sdi] = await Promise.all([find("Kamera bemannt"), find("Videostativ"), find("SDI-Kabel 50 m")]);
    if (!cam || !tripod) return;
    const b = await prisma.article.create({ data: { name: "Kamera-Set bemannt (Beispiel)", number: "1090", categoryId: cat?.id, isBundle: true, rentalPrice: 250, unit: "Set", quantity: 0, notes: "Beispiel-Bundle: Kamera, Stativ, SDI-Kabel" } });
    const parts = [cam, tripod, sdi].filter((x): x is NonNullable<typeof x> => !!x);
    await prisma.bundleItem.createMany({ data: parts.map((a, i) => ({ bundleId: b.id, articleId: a.id, quantity: 1, sortOrder: i })) });
  });
  await once("seed_v12_preis_beispiel", async () => {
    // Beispielpreis, damit Zusatzmaterial über die Anlage hinaus berechnet wird
    await prisma.article.updateMany({ where: { name: "PTZ-Kamera (Beispiel)", rentalPrice: null }, data: { rentalPrice: 60 } });
  });
  await once("seed_v13_geraete", async () => {
    // Beispiel-Einzelgeräte zum Scannen
    const cam = await prisma.article.findFirst({ where: { name: { startsWith: "Kamera bemannt" } }, include: { units: true } });
    if (cam && !cam.units.length) {
      await prisma.inventoryUnit.createMany({ data: [1, 2].map((n) => ({ articleId: cam.id, inventoryNo: `CAM-0${n}`, serial: `SN-DEMO-${n}` })) });
    }
  });
  await once("seed_v14_fahrzeuge", async () => {
    if (await prisma.vehicle.count()) return;
    await prisma.vehicle.createMany({ data: [
      { name: "Sprinter 1 (Beispiel)", plate: "XX-FF 101", payloadKg: 1100, volumeM3: 10.5, sortOrder: 1 },
      { name: "Anhänger Regie (Beispiel)", plate: "XX-FF 201", payloadKg: 1300, volumeM3: 9, sortOrder: 2 },
    ] });
  });
  await once("seed_v16_eigenes_material", async () => {
    // Positionen, bei denen die Person ihr Material mitbringt, je mit Platzhalter für Anlagen, Add-ons und Jobs
    for (const name of ["Startkamera", "Zielkamera", "Drohnenpilot", "Sprecher"]) {
      const p = await prisma.position.upsert({ where: { name }, create: { name, sortOrder: 3, bringsGear: true }, update: { bringsGear: true } });
      if (p.active) await prisma.article.upsert({ where: { crewPositionId: p.id }, create: { name: `${name} mit Material`, placeholder: true, quantity: 0, unit: "Pers.", customerVisible: true, crewPositionId: p.id }, update: {} });
    }
  });
  await once("seed_v15_kalendergruppen", async () => {
    if (await prisma.calendarGroup.count()) return;
    await prisma.calendarGroup.createMany({ data: [
      { name: "Team", color: "#3b82f6", teamCanAdd: true, sortOrder: 1 },
      { name: "Büro", color: "#a855f7", sortOrder: 2 },
      { name: "Fremde Veranstaltungen Deutschland", color: "#ef4444", external: true, sortOrder: 3 },
      { name: "Fremde Veranstaltungen Niederlande", color: "#f97316", external: true, sortOrder: 4 },
      { name: "Fremde Veranstaltungen Europa", color: "#14b8a6", external: true, sortOrder: 5 },
    ] });
  });
  await once("seed_v16_beistellungen", async () => {
    // Startwerte ohne Leistungsangaben: die trägt das Büro ein
    if (!(await prisma.needTemplate.count()))
      await prisma.needTemplate.createMany({ data: [
        { area: "STROM", name: "Stromanschluss für Regie und Technik", place: "am Regieplatz", sortOrder: 1 },
        { area: "INTERNET", name: "Internetanschluss mit Netzwerkkabel", place: "am Regieplatz", sortOrder: 2 },
        { area: "PLATZ", name: "Ebener Stellplatz für die Regie mit Sicht auf die Bahn", place: "nach Aufbauplan", sortOrder: 3 },
        { area: "ZUFAHRT", name: "Freie Zufahrt zum Gelände für Auf- und Abbau", sortOrder: 4 },
        { area: "PERSONAL", name: "Ansprechpartner vor Ort ab Aufbaubeginn", sortOrder: 5 },
        { area: "WASSER", name: "Wasseranschluss zum Füllen des Ballasts", place: "an der LED-Wand", ledOnly: true, sortOrder: 6 },
      ] });
    if (!(await prisma.planSymbol.findFirst({ where: { shape: "WATER" } }))) {
      const max = (await prisma.planSymbol.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? 0;
      await prisma.planSymbol.create({ data: { name: "Wasseranschluss", shape: "WATER", prefix: "W", color: "#0284c7", kind: "POINT", sortOrder: max + 1 } });
    }
  });
  await once("daten_termine_2027", async () => {
    // Von Cedrik am 29.12.2026 freigegeben. ETPC: tractorpulling.com, Stand 27.12.2026 (vorläufig). Tage, die schon eingetragen sind, bleiben unberührt.
    const day = (s: string) => new Date(`${s}T00:00:00Z`);
    const lists: Record<string, [from: string, to: string | null, name: string, place: string][]> = {
      ETPC: [
        ["2027-04-24", "2027-04-25", "Euro Cup Füchtorf", "48336 Füchtorf"],
        ["2027-05-08", "2027-05-09", "Euro Cup Scorton", "Scorton, Großbritannien"],
        ["2027-05-14", null, "Euro Cup Lidköping", "Lidköping, Schweden"],
        ["2027-06-04", "2027-06-05", "Euro Cup Bernay", "Bernay, Frankreich"],
        ["2027-06-05", "2027-06-06", "Euro Cup Berghausen", "57319 Berghausen"],
        ["2027-06-19", "2027-06-20", "Euro Cup Made", "Made, Niederlande"],
        ["2027-07-03", null, "Euro Cup Ekeröd", "Ekeröd, Schweden"],
        ["2027-07-09", "2027-07-10", "Europameisterschaft Putten", "Putten, Niederlande"],
        ["2027-07-17", null, "Euro Cup Edewecht", "26188 Edewecht"],
        ["2027-07-30", "2027-07-31", "Euro Cup Brande", "Brande, Dänemark"],
        ["2027-08-14", null, "Euro Cup Knutwil", "6213 Knutwil, Schweiz"],
        ["2027-08-15", null, "Euro Cup Zele", "Zele, Belgien"],
        ["2027-08-28", "2027-08-29", "Euro Cup Great Eccleston", "Great Eccleston, Großbritannien"],
        ["2027-09-04", "2027-09-05", "Euro Cup Sonsbeck", "47665 Sonsbeck"],
      ],
      NTTM: [["2027-03-27", null, "NTTM-Auftakt Kleinvollstedt", "Kleinvollstedt"]],
    };
    for (const [code, rows] of Object.entries(lists)) {
      const series = await prisma.series.findUnique({ where: { code } });
      if (!series) continue;
      for (const [from, to, name, place] of rows) {
        if (await prisma.seriesEvent.findFirst({ where: { seriesId: series.id, date: day(from) } })) continue;
        await prisma.seriesEvent.create({ data: { seriesId: series.id, name, date: day(from), endDate: to ? day(to) : null, place } });
      }
    }
    // Serie nicht bekannt, daher als fremde Veranstaltung
    const group = await prisma.calendarGroup.findUnique({ where: { name: "Fremde Veranstaltungen Deutschland" } });
    if (!group) return;
    for (const [from, to, title, place] of [
      ["2027-05-21", "2027-05-22", "Tractor Pulling Anholt", "Anholt"],
      ["2027-05-30", null, "Trecker-Treck Visselhövede", "27374 Visselhövede"],
    ] as const) {
      if (await prisma.calendarEvent.findFirst({ where: { groupId: group.id, date: day(from) } })) continue;
      await prisma.calendarEvent.create({ data: { title, date: day(from), endDate: to ? day(to) : null, place, groupId: group.id } });
    }
  });
}

main().finally(() => prisma.$disconnect());
