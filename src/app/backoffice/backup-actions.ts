"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { KEY_REQUEST } from "@/lib/backup";
import { prisma } from "@/lib/db";

/** Bittet um eine Sicherung. Der Container „cron“ schaut jede Minute nach (deploy/crontab). */
export async function requestBackup() {
  await requireAdmin();
  const value = new Date().toISOString();
  await prisma.setting.upsert({ where: { key: KEY_REQUEST }, update: { value }, create: { key: KEY_REQUEST, value } });
  revalidatePath("/backoffice/sicherung");
}
