"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { track } from "@/lib/track";

export type PushState = "unsupported" | "denied" | "off" | "on" | "busy";
const b64 = (s: string) => { const p = "=".repeat((4 - (s.length % 4)) % 4); const raw = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(raw, (c) => c.charCodeAt(0)); };
const supported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** Opt-in prayer/Hifz reminders. Asks for browser permission only when the user presses the button. */
export function usePush() {
  const [state, setState] = useState<PushState>("off");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!supported()) { setState("unsupported"); return; }
    if (Notification.permission === "denied") { setState("denied"); return; }
    navigator.serviceWorker.getRegistration().then((r) => r?.pushManager.getSubscription()).then((s) => setState(s ? "on" : "off")).catch(() => {});
  }, []);
  const enable = useCallback(async (prefs = { prayer: true, hifz: true }) => {
    setError(null); setState("busy");
    try {
      const { key } = await api<{ key: string }>("/v1/push/key");
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return false; }
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) }));
      const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      await api("/v1/push/subscribe", { method: "POST", json: { endpoint: j.endpoint, keys: j.keys, prefs } });
      track("push_optin"); setState("on"); return true;
    } catch (e: any) { setError(e?.status === 401 ? "signin" : e?.status === 503 ? "unavailable" : "failed"); setState("off"); return false; }
  }, []);
  const disable = useCallback(async () => {
    setState("busy");
    try {
      const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
      if (sub) { await api("/v1/push/subscribe", { method: "DELETE", json: { endpoint: sub.endpoint } }).catch(() => {}); await sub.unsubscribe(); }
    } finally { setState("off"); }
  }, []);
  return { state, error, enable, disable };
}
