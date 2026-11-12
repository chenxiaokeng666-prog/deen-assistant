import { API } from "@/lib/api";

/** First-party events only (no third-party trackers). The visitor id is a random value kept in this browser. */
const KEY = "deen:visitor";
export function visitorId(): string {
  try {
    let v = localStorage.getItem(KEY);
    if (!v || v.length < 8) { v = (crypto.randomUUID?.() ?? `${Date.now()}${Math.random()}`).replace(/-/g, "").slice(0, 32); localStorage.setItem(KEY, v); }
    return v;
  } catch { return `session${Math.random().toString(36).slice(2, 12)}`; }
}
export function track(name: "visit" | "share" | "install" | "push_optin" | "signup_click" | "trial_gate_seen", meta?: Record<string, string | number | boolean>) {
  try { void fetch(`${API}/v1/events`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, visitor: visitorId(), meta }), keepalive: true }).catch(() => {}); } catch { /* analytics must never break the page */ }
}
/** Once per browser tab session (for "visit"). */
export function trackOnce(name: Parameters<typeof track>[0]) {
  try { const k = `deen:tracked:${name}`; if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, "1"); } catch { /* still track */ }
  track(name);
}
