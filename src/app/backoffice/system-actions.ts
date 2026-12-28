"use server";

import { gate } from "@/lib/gate";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireBackoffice } from "@/lib/auth";
import { SETTINGS } from "@/lib/settings";

export async function saveSettings(f: FormData) {
  await gate("einstellungen", "system.saveSettings", "Einstellungen ändern", f);
  await requireBackoffice();
  for (const key of Object.keys(SETTINGS)) {
    if (!f.has(key)) continue; // wird an anderer Stelle gepflegt
    const value = String(f.get(key) ?? "");
    await prisma.setting.upsert({ where: { key }, update: { value }, create: { key, value } });
  }
  revalidatePath("/", "layout");
}
