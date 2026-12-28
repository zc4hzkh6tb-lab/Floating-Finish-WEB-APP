"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Lädt die Seite alle 5 Sekunden neu, solange auf eine Sicherung gewartet wird. */
export default function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}
