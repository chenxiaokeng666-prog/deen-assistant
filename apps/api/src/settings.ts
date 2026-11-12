import { eq, setting, type Db } from "@deen/db";

export interface SettingDef { default: number | string | boolean; kind: "int" | "string" | "bool"; min?: number; max?: number; help: string }
/** Every setting an admin may change. Defaults come from the environment where one existed before. */
export const SETTING_DEFS: Record<string, SettingDef> = {
  chat_daily_limit: { default: Number(process.env.CHAT_DAILY_LIMIT ?? 100), kind: "int", min: 1, max: 10000, help: "Questions each user may ask per day" },
  voice_hourly_limit: { default: Number(process.env.VOICE_HOURLY_LIMIT ?? 60), kind: "int", min: 1, max: 1000, help: "Voice transcriptions each user may make per hour" },
  anon_daily_limit: { default: 3, kind: "int", min: 0, max: 50, help: "Free questions per visitor per day without an account (0 turns the free trial off)" },
  anon_global_daily_limit: { default: 300, kind: "int", min: 0, max: 100000, help: "Total free-trial questions per day across all visitors (protects the AI budget)" },
  answer_cache_enabled: { default: true, kind: "bool", help: "Serve saved verified answers instantly to repeated first questions (turn off to always generate fresh answers)" },
  signups_enabled: { default: true, kind: "bool", help: "Allow new accounts (existing users can still sign in)" },
  maintenance_message: { default: "", kind: "string", max: 300, help: "Banner shown to every visitor (empty = no banner)" },
};
export type SettingKey = keyof typeof SETTING_DEFS;

export function validateSetting(key: string, v: unknown): { ok: true; value: number | string | boolean } | { ok: false; error: string } {
  const d = SETTING_DEFS[key]; if (!d) return { ok: false, error: "unknown_setting" };
  if (d.kind === "int") return Number.isInteger(v) && (v as number) >= (d.min ?? 0) && (v as number) <= (d.max ?? Infinity) ? { ok: true, value: v as number } : { ok: false, error: `must be a whole number ${d.min}-${d.max}` };
  if (d.kind === "bool") return typeof v === "boolean" ? { ok: true, value: v } : { ok: false, error: "must be true or false" };
  return typeof v === "string" && v.length <= (d.max ?? 1000) ? { ok: true, value: v.trim() } : { ok: false, error: `must be text up to ${d.max} characters` };
}

/** Settings with a short in-memory cache so hot paths (rate limiters, the banner) never wait on the database. */
export function createSettings(db: Db, ttlMs = 10_000) {
  let cache: Record<string, unknown> = {}; let loadedAt = 0; let inflight: Promise<void> | null = null;
  const refresh = () => (inflight ??= (async () => {
    try { cache = Object.fromEntries((await db.select().from(setting)).map((r) => [r.key, r.value])); loadedAt = Date.now(); } catch { /* keep the last good values */ } finally { inflight = null; }
  })());
  /** Synchronous read: returns the cached value (or the default) and refreshes in the background when stale. */
  const get = <T extends number | string | boolean>(key: SettingKey): T => {
    if (Date.now() - loadedAt > ttlMs) void refresh();
    return (key in cache ? cache[key] : SETTING_DEFS[key]!.default) as T;
  };
  const all = async () => { await refresh(); return Object.fromEntries(Object.entries(SETTING_DEFS).map(([k, d]) => [k, { value: k in cache ? cache[k] : d.default, default: d.default, kind: d.kind, min: d.min, max: d.max, help: d.help }])); };
  const set = async (key: string, value: unknown, by: string) => {
    await db.insert(setting).values({ key, value: value as any, updatedBy: by }).onConflictDoUpdate({ target: setting.key, set: { value: value as any, updatedBy: by, updatedAt: new Date() } });
    cache = { ...cache, [key]: value }; loadedAt = Date.now();
  };
  void refresh();
  return { get, all, set, refresh };
}
export type Settings = ReturnType<typeof createSettings>;
