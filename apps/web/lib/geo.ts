import { api } from "@/lib/api";

export interface GeoResult { name: string; lat: number; lng: number; timeZone: string }
/** Best-effort geocoding: null (never throws) so saving a profile still works when the location service is down. */
export async function geocodeSafe(q: string): Promise<GeoResult | null> {
  if (q.trim().length < 2) return null;
  try { return await api<GeoResult>(`/v1/geocode?q=${encodeURIComponent(q.trim())}`); } catch { return null; }
}
/** Remember a resolved place so prayer times and Ramadan open at the user's location. */
export const rememberPlace = (g: GeoResult) => { try { localStorage.setItem("deen:place", JSON.stringify({ name: g.name, lat: g.lat, lng: g.lng, timeZone: g.timeZone })); } catch {} };
