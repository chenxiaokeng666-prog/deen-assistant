import { timeZoneFor } from "./prayer.js";

export interface Place { lat: number; lng: number; name: string; timeZone: string }
type Fetch = typeof fetch;

const cache = new Map<string, { at: number; value: Place | null }>();
const TTL = 24 * 3600_000;
let nextSlot = 0;
/** Nominatim's usage policy: at most one request per second. */
async function throttle() { const wait = Math.max(0, nextSlot - Date.now()); nextSlot = Date.now() + wait + 1100; if (wait) await new Promise((r) => setTimeout(r, wait)); }
export const _clearGeocodeCache = () => { cache.clear(); nextSlot = 0; };

/** Place name -> coordinates and time zone via OpenStreetMap Nominatim. Only the place text leaves the server (never user identity). Null when not found. */
export async function geocode(query: string, f: Fetch = fetch): Promise<Place | null> {
  const key = query.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 120);
  if (key.length < 2) return null;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  await throttle();
  const url = `https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q: key, format: "jsonv2", limit: "1", "accept-language": "en" })}`;
  const r = await f(url, { headers: { "User-Agent": "DeenAssistant/2.0 (https://deenassistant.com)" }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`geocoding failed (${r.status})`);
  const j = (await r.json()) as { lat: string; lon: string; display_name: string }[];
  const top = j[0];
  const lat = Number(top?.lat), lng = Number(top?.lon);
  const value = top && Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng, name: top.display_name.split(",").slice(0, 3).join(",").trim(), timeZone: timeZoneFor(lat, lng) } : null;
  cache.set(key, { at: Date.now(), value });
  return value;
}
