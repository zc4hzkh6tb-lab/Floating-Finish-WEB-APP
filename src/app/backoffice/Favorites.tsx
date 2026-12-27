"use client";

import { createContext, useContext, useMemo, useState, useTransition } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { locate, MAX_FAVORITES, type Favorite } from "@/lib/nav";
import { saveFavorites } from "./favorite-actions";

type Ctx = { list: Favorite[]; failed: boolean; save: (next: Favorite[]) => void };
const FavoritesContext = createContext<Ctx>({ list: [], failed: false, save: () => {} });
export const useFavorites = () => useContext(FavoritesContext);

export function FavoritesProvider({ initial, children }: { initial: Favorite[]; children: React.ReactNode }) {
  const [list, setList] = useState(initial);
  const [failed, setFailed] = useState(false);
  const [, start] = useTransition();
  const value = useMemo<Ctx>(() => ({
    list,
    failed,
    save: (next) => {
      setList(next);
      setFailed(false);
      start(async () => {
        try {
          await saveFavorites(next);
        } catch {
          setList(list);
          setFailed(true);
        }
      });
    },
  }), [list, failed]);
  return <FavoritesContext value={value}>{children}</FavoritesContext>;
}

/** Stern neben dem Seitentitel: heftet die Seite in den Schnellzugriff oder nimmt sie wieder heraus. */
export function PinButton({ title }: { title: string }) {
  const { list, save } = useFavorites();
  const path = usePathname();
  const { tab, exact } = locate(path, useSearchParams());
  const target: Favorite = tab && exact ? tab : { href: path, label: title };
  const pinned = list.some((f) => f.href === target.href);
  const full = !pinned && list.length >= MAX_FAVORITES;
  const text = pinned ? "Aus dem Schnellzugriff nehmen" : full ? `Der Schnellzugriff ist voll (${MAX_FAVORITES})` : "In den Schnellzugriff legen";
  return (
    <button
      type="button"
      onClick={() => save(pinned ? list.filter((f) => f.href !== target.href) : [...list, target])}
      disabled={full}
      aria-pressed={pinned}
      aria-label={text}
      title={text}
      className={`ff-tap inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-xl leading-none transition hover:bg-neutral-800 disabled:opacity-40 print:hidden ${pinned ? "text-amber-400" : "text-neutral-500 hover:text-amber-300"}`}
    >
      {pinned ? "★" : "☆"}
    </button>
  );
}
