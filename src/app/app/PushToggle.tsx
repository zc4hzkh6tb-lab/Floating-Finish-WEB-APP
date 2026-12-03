"use client";

import { useEffect, useState } from "react";
import { savePushSub, removePushSub } from "./team-actions";

const b64 = (s: string) => {
  const p = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + p).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
};

/** Benachrichtigungen auf diesem Gerät ein-/ausschalten. */
export default function PushToggle({ publicKey }: { publicKey: string }) {
  const [state, setState] = useState<"loading" | "unsupported" | "off" | "on" | "denied" | "ios">("loading");
  useEffect(() => {
    (async () => {
      const ios = /iphone|ipad/i.test(navigator.userAgent) && !window.matchMedia("(display-mode: standalone)").matches;
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setState(ios ? "ios" : "unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  async function enable() {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") return setState("denied");
    const reg = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(publicKey) });
    const j = sub.toJSON();
    await savePushSub({ endpoint: j.endpoint!, p256dh: j.keys!.p256dh, auth: j.keys!.auth });
    setState("on");
  }
  async function disable() {
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) { await removePushSub(sub.endpoint); await sub.unsubscribe(); }
    setState("off");
  }

  if (!publicKey) return <p className="text-sm text-neutral-500">Push-Benachrichtigungen sind auf dem Server noch nicht eingerichtet. Ungelesene Nachrichten siehst du am Zähler bei „Chats“.</p>;
  if (state === "loading") return <p className="text-sm text-neutral-500">Prüfe …</p>;
  if (state === "ios") return <p className="text-sm text-neutral-400">Auf dem iPhone: erst über „Teilen → Zum Home-Bildschirm“ als App installieren, dann hier Benachrichtigungen einschalten.</p>;
  if (state === "unsupported") return <p className="text-sm text-neutral-500">Dieser Browser unterstützt keine Push-Benachrichtigungen.</p>;
  if (state === "denied") return <p className="text-sm text-neutral-400">Benachrichtigungen sind im Browser blockiert. In den Website-Einstellungen wieder erlauben.</p>;
  return state === "on" ? (
    <div className="flex items-center justify-between gap-2"><span className="text-sm text-emerald-300">🔔 Benachrichtigungen an</span><button type="button" onClick={disable} className="btn-ghost !py-1.5 text-sm">ausschalten</button></div>
  ) : (
    <button type="button" onClick={enable} className="btn-primary w-full">🔔 Benachrichtigungen bei neuen Nachrichten einschalten</button>
  );
}
