"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { AD_MEDIA, AD_PLACES, AD_SCENES, AD_STATUS } from "@/lib/ads";
import { AD_SETTINGS } from "@/lib/adsDb";
import { parseNum } from "@/lib/costing";
import { gate, inApproval } from "@/lib/gate";
import { isEmailList } from "@/lib/mail";

const str = (f: FormData, k: string, max = 500) => String(f.get(k) ?? "").trim().slice(0, max);
const refresh = () => { revalidatePath("/werbetool", "layout"); revalidatePath("/werbung"); };
const known = (o: object, v: string, def: string) => (Object.hasOwn(o, v) ? v : def);

/** Bei einer genehmigten Änderung muss der Admin den Fehler sehen, sonst zurück mit Hinweis auf der Seite. */
function reject(path: string, code: string, message: string): never {
  if (inApproval()) throw new Error(message);
  redirect(`${path}?fehler=${code}`);
}

export async function saveSlot(f: FormData) {
  await gate("werbung", "ads.saveSlot", "Werbefläche speichern", f);
  const id = str(f, "id");
  const name = str(f, "name", 120);
  const media = Object.keys(AD_MEDIA).filter((m) => f.get(`media_${m}`));
  if (!name || !media.length) reject("/werbetool/flaechen", "angaben", "Name oder Art der Werbung fehlt");
  const raw = str(f, "priceFrom");
  const price = parseNum(raw);
  if (raw && (price == null || price < 0)) reject("/werbetool/flaechen", "preis", "Der Preis ist keine gültige Zahl");
  const seconds = parseInt(str(f, "maxSeconds"), 10);
  const image = str(f, "image", 40);
  const data = {
    name, media, text: str(f, "text", 1000), unit: str(f, "unit", 80),
    place: known(AD_PLACES, str(f, "place"), "LIVESTREAM"), scene: known(AD_SCENES, str(f, "scene"), "logo"),
    image: image && (await prisma.siteImage.count({ where: { id: image } })) ? image : null,
    priceFrom: raw ? Math.round(price! * 100) / 100 : null,
    maxSeconds: seconds > 0 ? Math.min(3600, seconds) : null,
    askOften: !!f.get("askOften"), active: !!f.get("active"), sortOrder: Math.max(-100000, Math.min(100000, parseInt(str(f, "sortOrder"), 10) || 0)),
  };
  if (id) await prisma.adSlot.updateMany({ where: { id }, data });
  else await prisma.adSlot.create({ data });
  refresh();
  if (!inApproval()) redirect("/werbetool/flaechen?ok=1");
}

/** Anfragen behalten ihre eigene Kopie der Fläche. */
export async function deleteSlot(f: FormData) {
  await gate("werbung", "ads.deleteSlot", "Werbefläche löschen", f);
  await prisma.adSlot.deleteMany({ where: { id: str(f, "id") } });
  refresh();
}

export async function saveInquiry(f: FormData) {
  await gate("werbung", "ads.saveInquiry", "Werbeanfrage bearbeiten", f);
  const status = str(f, "status");
  if (!Object.hasOwn(AD_STATUS, status)) return;
  await prisma.adInquiry.updateMany({ where: { id: str(f, "id") }, data: { status, notes: str(f, "notes", 10000) || null } });
  refresh();
}

export async function deleteInquiry(f: FormData) {
  await gate("werbung", "ads.deleteInquiry", "Werbeanfrage löschen", f);
  await prisma.adInquiry.deleteMany({ where: { id: str(f, "id") } });
  refresh();
  if (!inApproval()) redirect("/werbetool");
}

/** Welche Termine Kunden im Werbeformular auswählen können. „shown“ sind alle Termine, die auf der Seite standen. */
export async function saveAdEvents(f: FormData) {
  await gate("werbung", "ads.saveAdEvents", "Termine für Werbung freigeben", f);
  const shown = f.getAll("shown").map(String);
  const on = f.getAll("on").map(String).filter((x) => shown.includes(x));
  await prisma.$transaction([
    prisma.seriesEvent.updateMany({ where: { id: { in: shown.filter((x) => !on.includes(x)) } }, data: { adOffer: false } }),
    prisma.seriesEvent.updateMany({ where: { id: { in: on } }, data: { adOffer: true } }),
  ]);
  refresh();
  if (!inApproval()) redirect("/werbetool/termine?ok=1");
}

export async function saveAdSettings(f: FormData) {
  await gate("werbung", "ads.saveAdSettings", "Einstellungen der Werbeseite", f);
  const mail = str(f, "werbung_mail");
  if (mail && !isEmailList(mail)) reject("/werbetool/einstellungen", "mail", "Die Mailadresse ist ungültig");
  const values = Object.keys(AD_SETTINGS).map((key) => ({ key, value: str(f, key, 3000).replace(/\r\n/g, "\n") }));
  await prisma.$transaction(values.map(({ key, value }) => prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } })));
  refresh();
  if (!inApproval()) redirect("/werbetool/einstellungen?ok=1");
}
