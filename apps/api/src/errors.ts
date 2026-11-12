/** Small in-memory ring buffer of recent server-side problems, shown in the admin System page (the pm2 log stays the source of truth). */
export interface ErrorEntry { at: string; source: string; message: string }
const buf: ErrorEntry[] = [];
export function recordError(source: string, err: unknown) {
  const message = (err instanceof Error ? err.message : String(err)).replace(/\s+/g, " ").slice(0, 300);
  buf.push({ at: new Date().toISOString(), source, message });
  if (buf.length > 100) buf.shift();
  console.error(`[${source}]`, message);
}
export const recentErrors = (n = 50) => buf.slice(-n).reverse();
export const _clearErrors = () => { buf.length = 0; };
