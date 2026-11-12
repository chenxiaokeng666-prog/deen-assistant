/** Fixed-window in-memory limiter (single process). `max` may be a function so limits can change at runtime from admin settings. */
export function createLimiter(max: number | (() => number), windowMs: number) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (key: string, now = Date.now()) => {
    const limit = typeof max === "function" ? max() : max;
    const h = hits.get(key);
    if (!h || h.reset <= now) { hits.set(key, { n: 1, reset: now + windowMs }); return limit >= 1; }
    h.n += 1;
    return h.n <= limit;
  };
}
