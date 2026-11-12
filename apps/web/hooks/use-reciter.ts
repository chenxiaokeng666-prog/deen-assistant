"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth-client";

export interface ReciterInfo { id: string; name: string; ar?: string }
const KEY = "deen:reciter";
export const DEFAULT_RECITER = "ar.alafasy";
export const storedReciter = () => { try { return localStorage.getItem(KEY) || DEFAULT_RECITER; } catch { return DEFAULT_RECITER; } };

let listCache: Promise<{ default: string; surah: ReciterInfo[]; ayahIds: string[] }> | null = null;
export const loadReciters = () => (listCache ??= api<{ default: string; surah: ReciterInfo[]; ayahIds: string[] }>("/v1/reciters").catch((e) => { listCache = null; throw e; }));

/** The reciter list, and the user's choice: remembered in this browser and, when signed in, on the account. */
export function useReciter() {
  const { data: session } = authClient.useSession();
  const [list, setList] = useState<ReciterInfo[]>([]);
  const [reciter, setReciterState] = useState<string>(DEFAULT_RECITER);
  useEffect(() => { setReciterState(storedReciter()); loadReciters().then((r) => setList(r.surah)).catch(() => {}); }, []);
  useEffect(() => {
    if (!session?.user) return;
    try { if (localStorage.getItem(KEY)) return; } catch {} // a choice made on this device wins until the user changes it
    api<{ reciter?: string }>("/v1/me").then((m) => { if (m.reciter) setReciterState(m.reciter); }).catch(() => {});
  }, [session?.user]);
  const setReciter = useCallback((id: string) => {
    setReciterState(id);
    try { localStorage.setItem(KEY, id); } catch {}
    if (session?.user) api("/v1/me", { method: "PUT", json: { reciter: id } }).catch(() => {});
  }, [session?.user]);
  return { list, reciter, setReciter };
}
