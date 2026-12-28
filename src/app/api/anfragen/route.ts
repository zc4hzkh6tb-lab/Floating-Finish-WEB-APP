import { NextResponse, after } from "next/server";
import { mailRequestReceived } from "@/lib/autoMail";
import { siteOrigin } from "@/lib/project";
import { prisma } from "@/lib/db";
import { bookingSchema, cameraBudget, evaluateRules } from "@/lib/booking";
import { loadMasterData } from "@/lib/masterdata";
import { seriesPerDay } from "@/lib/funding";
import { packageAddons } from "@/lib/addonFit";

export async function POST(req: Request) {
  const json = await req.json().catch(() => null);
  // Vor dem Update geöffnete Seiten kennen die Rechnungsanschrift noch nicht. Der Entwurf übersteht das Neuladen.
  if (json?.event && json.event.billingName === undefined) return NextResponse.json({ error: "Das Formular wurde erweitert. Bitte lade die Seite neu und ergänze die Rechnungsanschrift, deine Angaben bleiben erhalten." }, { status: 400 });
  const parsed = bookingSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Angaben", issues: parsed.error.issues }, { status: 400 });
  }
  const { event, setup, addons, ledWall, answers } = parsed.data;

  const questions = await prisma.customQuestion.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } });
  for (const q of questions) {
    if (q.required && !answers[q.id]?.trim()) return NextResponse.json({ error: `Bitte beantworten: ${q.label}` }, { status: 400 });
  }
  const customAnswers = questions
    .filter((q) => answers[q.id]?.trim())
    .map((q) => ({ label: q.label, answer: q.type === "YESNO" ? (answers[q.id] === "ja" ? "Ja" : "Nein") : answers[q.id].trim() }));

  // Serien je Tag; ältere offene Buchungsseiten schicken nur eine gemeinsame Auswahl
  const perDay = seriesPerDay(event.days, event.seriesCodes);
  const [pkg, series, addonRows] = await Promise.all([
    prisma.package.findUnique({ where: { code: setup.packageCode }, include: { includedAddons: { include: { addon: true } }, excludedAddons: { include: { addon: true } }, rig: { include: { excludedAddons: { include: { addon: true } } } } } }),
    prisma.series.findMany({ where: { code: { in: perDay.flat() } } }),
    prisma.addon.findMany({ where: { code: { in: addons.map((a) => a.code) } } }),
  ]);
  const md = await loadMasterData();
  const rules = evaluateRules(md.rules, perDay, md.packages);
  if (!pkg && !rules.customOffer) return NextResponse.json({ error: "Bitte ein Paket wählen" }, { status: 400 });
  if (pkg && pkg.sortOrder < rules.minSort) return NextResponse.json({ error: `Bei den gewählten Serien ist mindestens das Paket ${rules.minPackage?.name} nötig` }, { status: 400 });
  if (setup.ledPlayout && !md.ledPlayouts.some((o) => o.code === setup.ledPlayout)) return NextResponse.json({ error: "Unbekannte LED-Bespielung" }, { status: 400 });

  const fit = pkg ? packageAddons(pkg) : null;
  const included = new Set(fit?.includedAddonCodes ?? []);
  const dayKeys = new Set(event.days.map((d) => d.key));
  const chosen = addons.filter((a) => !included.has(a.code));
  const excluded = addonRows.find((r) => fit?.excludedAddonCodes.includes(r.code) && chosen.some((a) => a.code === r.code));
  if (excluded) return NextResponse.json({ error: `${excluded.name} ist mit dem Paket ${pkg?.name} nicht möglich` }, { status: 400 });
  for (const a of chosen) {
    if (!addonRows.some((r) => r.code === a.code)) return NextResponse.json({ error: `Unbekanntes Add-on ${a.code}` }, { status: 400 });
    if (a.dayKeys.some((k) => !dayKeys.has(k))) return NextResponse.json({ error: "Ungültiger Tag bei Add-on" }, { status: 400 });
  }
  const wantsLedWall = chosen.some((a) => addonRows.find((r) => r.code === a.code)?.isLedWall);
  const wallIncluded = md.addonCategories.some((c) => c.addons.some((a) => a.isLedWall && included.has(a.code)));
  const fromUs = setup.ledWallSource === "VON_UNS";
  if (wantsLedWall ? !fromUs : fromUs && !wallIncluded) return NextResponse.json({ error: "Angaben zur LED-Wand passen nicht zusammen" }, { status: 400 });
  const cameraCodes = new Set(md.addonCategories.filter((c) => c.group === "KAMERA").flatMap((c) => c.addons.map((a) => a.code)));
  const cams = cameraBudget(md.packages.find((p) => p.code === pkg?.code), setup.perspectives, cameraCodes, chosen);
  if (cams.over) return NextResponse.json({ error: `Zu viele Kameras: ${cams.total} gewählt, ${cams.limit} möglich` }, { status: 400 });
  if (fromUs && !ledWall) return NextResponse.json({ error: "Angaben zur LED-Wand fehlen" }, { status: 400 });

  const booking = await prisma.$transaction(async (tx) => {
    const b = await tx.bookingRequest.create({
      data: {
        organizer: event.organizer,
        contactName: event.contactName,
        contactEmail: event.contactEmail,
        contactPhone: event.contactPhone,
        billingName: event.billingName,
        billingStreet: event.billingStreet,
        billingZip: event.billingZip,
        billingCity: event.billingCity,
        billingCountry: event.billingCountry,
        vatId: event.vatId || null,
        billingContactName: event.billingContactName,
        billingContactEmail: event.billingContactEmail,
        billingContactPhone: event.billingContactPhone,
        extraContacts: event.extraContacts.length ? event.extraContacts : undefined,
        eventName: event.eventName,
        eventLocation: event.eventLocation,
        expectedVisitors: event.expectedVisitors ?? null,
        classes: event.classes,
        otherSeries: event.otherSeries || null,
        catering: event.catering || null,
        accommodation: event.accommodation || null,
        internet: event.internet || null,
        notes: event.notes || null,
        customAnswers: customAnswers.length ? customAnswers : undefined,
        perspectives: setup.perspectives,
        speakers: setup.speakers,
        ledPlayout: setup.ledPlayout || null,
        ledWallSource: setup.ledWallSource,
        packageId: pkg?.id ?? null,
        customOffer: rules.customOffer,
        ruleHints: rules.messages,
        series: { create: series.map((s) => ({ seriesId: s.id })) },
      },
    });
    const dayIds = new Map<string, string>();
    for (const [i, d] of event.days.entries()) {
      const row = await tx.bookingDay.create({
        data: { bookingId: b.id, date: new Date(d.date + "T00:00:00Z"), startTime: d.startTime, endTime: d.endTime, note: d.note || null, seriesCodes: series.map((s) => s.code).filter((c) => perDay[i].includes(c)) },
      });
      dayIds.set(d.key, row.id);
    }
    for (const a of chosen) {
      const addon = addonRows.find((r) => r.code === a.code)!;
      await tx.bookingAddon.create({
        data: { bookingId: b.id, addonId: addon.id, days: { create: a.dayKeys.map((k) => ({ dayId: dayIds.get(k)! })) } },
      });
    }
    if (fromUs && ledWall) {
      await tx.ledWallRequest.create({
        data: { bookingId: b.id, count: ledWall.count, size: ledWall.size, placements: ledWall.placements, hasMount: ledWall.hasMount, mountInfo: (ledWall.hasMount && ledWall.mountInfo) || null, mountTerms: ledWall.hasMount ? md.texts.led_haftung : null },
      });
    }
    await tx.bookingEvent.create({ data: { bookingId: b.id, actor: "Kunde", text: "Anfrage über die Buchungsseite eingegangen" + (rules.customOffer ? " (laut Regel: eigenes Angebot nötig)" : "") } });
    return b;
  });

  const origin = await siteOrigin();
  after(() => mailRequestReceived(booking.id, origin));
  return NextResponse.json({ id: booking.id, number: booking.number }, { status: 201 });
}
