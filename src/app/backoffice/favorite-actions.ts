"use server";

import { Prisma } from "@prisma/client";
import { requireBackoffice } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { cleanFavorites, type Favorite } from "@/lib/nav";

/** Speichert den eigenen Schnellzugriff. Eigene Einstellung, deshalb ohne Bereichsrecht. */
export async function saveFavorites(list: Favorite[]) {
  const user = await requireBackoffice();
  const favorites = cleanFavorites(list);
  await prisma.user.update({ where: { id: user.id }, data: { favorites: favorites.length ? favorites : Prisma.DbNull } });
}
