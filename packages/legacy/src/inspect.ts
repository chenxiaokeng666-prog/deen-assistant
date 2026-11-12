// Prints only JSON key shapes (never content) of legacy chat rows.
import { legacyConn } from "./mysql.js";
const c = await legacyConn();
const [rows] = await c.query("select message, response from chat_histories") as any;
const shape = (v: any, d = 0): any => v && typeof v === "object" && !Array.isArray(v) && d < 2 ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x, d + 1)])) : Array.isArray(v) ? `array(${v.length ? typeof v[0] : "empty"})` : typeof v;
const agg = (name: string, list: any[]) => { const m = new Map<string, number>(); for (const x of list) { const s = JSON.stringify(shape(x)); m.set(s, (m.get(s) ?? 0) + 1); } console.log(name, [...m].sort((a, b) => b[1] - a[1]).slice(0, 6)); };
const parse = (s: string | null) => { try { return s ? JSON.parse(s) : null; } catch { return "UNPARSEABLE"; } };
agg("message", rows.map((r: any) => parse(r.message)));
agg("response", rows.map((r: any) => parse(r.response)));
await c.end();
