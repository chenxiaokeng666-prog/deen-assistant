const KEY = "deen:days";
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const prev = (k: string) => { const [y, m, d] = k.split("-").map(Number); return dayKey(new Date(y!, m! - 1, d! - 1)); };

/** Consecutive days (ending today or yesterday) on which the app was opened. Stored only in this browser. */
export function streakOf(days: string[], today: string): number {
  const set = new Set(days); let k = set.has(today) ? today : prev(today);
  if (!set.has(k)) return 0;
  let n = 0; while (set.has(k)) { n++; k = prev(k); }
  return n;
}
export function recordVisit(now = new Date()): number {
  const today = dayKey(now);
  try {
    const days: string[] = JSON.parse(localStorage.getItem(KEY) ?? "[]").filter((x: unknown) => typeof x === "string").slice(-400);
    if (!days.includes(today)) { days.push(today); localStorage.setItem(KEY, JSON.stringify(days)); }
    return streakOf(days, today);
  } catch { return 1; }
}
