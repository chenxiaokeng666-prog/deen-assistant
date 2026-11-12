"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth-client";

export interface PlaceInfo { name?: string; lat: number; lng: number; timeZone?: string }
const KEY = "deen:place";
const read = (): PlaceInfo | null => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? "null"); return v && Number.isFinite(v.lat) && Number.isFinite(v.lng) ? v : null; } catch { return null; } };
export type PlaceError = "notFound" | "denied" | "failed" | null;

/** The user's place for prayer times and Ramadan: remembered in this browser, defaulting to the saved profile location. */
export function usePlace() {
  const { data: session } = authClient.useSession();
  const [place, setPlaceState] = useState<PlaceInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<PlaceError>(null);
  useEffect(() => {
    const saved = read(); if (saved) { setPlaceState(saved); return; }
    if (!session?.user) return;
    api<{ latitude: number | null; longitude: number | null; placeName: string | null }>("/v1/me").then((m) => { if (m.latitude != null && m.longitude != null) setPlaceState({ lat: m.latitude, lng: m.longitude, name: m.placeName ?? undefined }); }).catch(() => {});
  }, [session?.user]);

  const set = useCallback((p: PlaceInfo) => { setPlaceState(p); try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {} }, []);
  const findByName = useCallback(async (q: string) => {
    if (q.trim().length < 2) return; setBusy(true); setError(null);
    try { const r = await api<{ name: string; lat: number; lng: number; timeZone: string }>(`/v1/geocode?q=${encodeURIComponent(q.trim())}`); set({ name: r.name, lat: r.lat, lng: r.lng, timeZone: r.timeZone }); }
    catch (e: any) { setError(e?.status === 404 ? "notFound" : "failed"); } finally { setBusy(false); }
  }, [set]);
  const useGps = useCallback(() => {
    if (!navigator.geolocation) { setError("failed"); return; }
    setBusy(true); setError(null);
    navigator.geolocation.getCurrentPosition(
      (p) => { set({ lat: p.coords.latitude, lng: p.coords.longitude, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, name: undefined }); setBusy(false); },
      () => { setError("denied"); setBusy(false); }, { timeout: 15000 });
  }, [set]);
  return { place, busy, error, findByName, useGps };
}
