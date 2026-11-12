import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminAudit, createDb, eq, inArray, profile, sql, user } from "@deen/db";
import { createApp } from "./app.js";
import { _clearErrors, recordError } from "./errors.js";
import { createSettings, SETTING_DEFS, validateSetting, type Settings } from "./settings.js";

const { db, pool } = createDb();
const tag = `adm${Date.now().toString(36)}`;
const created: string[] = [];

/** In-memory settings: app-level tests must never write the live site's settings rows. */
function memorySettings(): Settings {
  const m: Record<string, unknown> = {};
  return {
    get: ((k: string) => (k in m ? m[k] : (SETTING_DEFS as any)[k].default)) as any,
    all: async () => Object.fromEntries(Object.entries(SETTING_DEFS).map(([k, d]) => [k, { value: k in m ? m[k] : d.default, default: d.default, kind: d.kind, min: d.min, max: d.max, help: d.help }])),
    set: async (k: string, v: unknown) => { m[k] = v; }, refresh: async () => {},
  } as unknown as Settings;
}
const stub = async function* (input: any): AsyncGenerator<any> {
  yield { type: "done", answer: `Answer about ${input.message}`, followups: [], citations: [{ ref: "quran:2:153", text: "t", language: "en" }], audio: [], stats: { model: "m", inputTokens: 10, outputTokens: 5, latencyMs: 900, firstTokenMs: 300, toolCalls: 1, retrieval: "pre" } };
};
const settings = memorySettings();
const app = createApp({ db, agentStream: stub as any, settings });
const J = { "content-type": "application/json", origin: "http://localhost:3000" };
let ipSeq = 0; // each auth call gets its own client IP so the per-IP auth limiter never interferes
const jx = () => ({ ...J, "x-forwarded-for": `10.77.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}` });

interface Acct { id: string; email: string; h: Record<string, string> }
async function account(name: string, role: "user" | "admin" | "super-admin" = "user"): Promise<Acct> {
  const email = `${tag}-${name}@example.test`; created.push(email);
  const su = await app.request("/api/auth/sign-up/email", { method: "POST", headers: jx(), body: JSON.stringify({ email, password: "correct-horse-battery", name: `${name} ${tag}` }) });
  const h = { ...jx(), cookie: su.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") };
  const id = (await (await app.request("/v1/me", { headers: h })).json()).id as string;
  if (role !== "user") await db.insert(profile).values({ userId: id, role }).onConflictDoUpdate({ target: profile.userId, set: { role } });
  return { id, email, h };
}
const call = (a: Acct | null, method: string, path: string, body?: unknown) => app.request(`/v1/admin${path}`, { method, headers: a ? a.h : jx(), body: body === undefined ? undefined : JSON.stringify(body) });
const ask = async (a: Acct, message: string, extra: Record<string, unknown> = {}) => {
  const t = await (await app.request("/v1/chat/stream", { method: "POST", headers: a.h, body: JSON.stringify({ message, locale: "en", ...extra }) })).text();
  if (!/event: done/.test(t)) throw new Error("stream: " + t.slice(0, 300));
  return { chatId: JSON.parse(/data: (\{"chatId".*)\n/.exec(t)![1]!).chatId as string, messageId: JSON.parse(/event: done\ndata: (.*)\n/.exec(t)![1]!).messageId as number };
};

let sa: Acct, ad: Acct, u1: Acct, u2: Acct;
beforeAll(async () => { sa = await account("super", "super-admin"); ad = await account("admin", "admin"); u1 = await account("user1"); u2 = await account("user2"); });
afterAll(async () => {
  await db.delete(adminAudit).where(inArray(adminAudit.adminId, [sa.id, ad.id]));
  for (const e of created) await db.delete(user).where(eq(user.email, e));
  await pool.end();
});

describe("access control", () => {
  const routes: [string, string][] = [["GET", "/stats"], ["GET", "/users"], ["GET", "/users/x"], ["GET", "/chats"], ["GET", "/chats/x"], ["GET", "/reports"], ["GET", "/insights"], ["GET", "/system"], ["GET", "/settings"], ["GET", "/audit"], ["PUT", "/settings"], ["PATCH", "/users/x"], ["POST", "/users/x/revoke-sessions"], ["DELETE", "/users/x"], ["PATCH", "/reports/1"]];
  it.each(routes)("%s %s: 401 signed out, 403 for a normal user", async (m, p) => {
    expect((await call(null, m, p, m === "GET" ? undefined : {})).status).toBe(401);
    expect((await call(u1, m, p, m === "GET" ? undefined : {})).status).toBe(403);
  });
  it("admins can read everything; writes that need super-admin say so", async () => {
    for (const p of ["/stats", "/users", "/chats", "/reports", "/insights", "/system", "/settings", "/audit"]) expect((await call(ad, "GET", p)).status, p).toBe(200);
    expect((await call(ad, "PUT", "/settings", { chat_daily_limit: 5 })).status).toBe(403);
    expect((await call(ad, "DELETE", `/users/${u2.id}`, { confirmEmail: u2.email })).status).toBe(403);
  });
});

describe("users", () => {
  it("lists with search, filters, sorting and pagination", async () => {
    const all = await (await call(sa, "GET", `/users?q=${tag}&pageSize=2&sort=email&order=asc`)).json();
    expect(all.total).toBe(4); expect(all.items).toHaveLength(2); expect(all.page).toBe(1);
    const emails = all.items.map((i: any) => i.email); expect(emails).toEqual([...emails].sort());
    const p2 = await (await call(sa, "GET", `/users?q=${tag}&pageSize=2&page=2&sort=email&order=asc`)).json(); expect(p2.items).toHaveLength(2); expect(p2.items[0].email > emails[1]).toBe(true);
    expect((await (await call(sa, "GET", `/users?q=${tag}&role=admin`)).json()).items.map((i: any) => i.role)).toEqual(["admin"]);
    expect((await (await call(sa, "GET", `/users?q=${tag}&status=disabled`)).json()).total).toBe(0);
    expect((await (await call(sa, "GET", `/users?q=${tag}&source=legacy`)).json()).total).toBe(0);
    const row = (await (await call(sa, "GET", `/users?q=${tag}-user1`)).json()).items[0]; expect(row).toMatchObject({ role: "user", is_active: true, chats: 0, questions: 0, legacy: false, placeholderEmail: true }); expect(row.providers).toContain("credential");
  });
  it("treats % and _ in the search box literally, and rejects bad parameters", async () => {
    expect((await (await call(sa, "GET", "/users?q=%25")).json()).total).toBe(0);
    for (const bad of ["page=0", "pageSize=1000", "role=king", "status=zombie", "order=sideways"]) expect((await call(sa, "GET", `/users?${bad}`)).status, bad).toBe(400);
    expect((await call(sa, "GET", "/users?sort=DROP%20TABLE")).status).toBe(200); // unknown sort falls back to the default, never reaches SQL
  });
  it("detail shows activity counts and is audited; unknown ids are 404", async () => {
    await ask(u1, "a question");
    const d = await (await call(ad, "GET", `/users/${u1.id}`)).json();
    expect(d).toMatchObject({ id: u1.id, email: u1.email, role: "user", is_active: true, chats: 1, questions: 1, active_sessions: 1 }); expect(d.recentChats).toHaveLength(1);
    expect((await call(ad, "GET", "/users/nope")).status).toBe(404);
    const audit = await (await call(sa, "GET", "/audit?action=view_user")).json(); expect(audit.items.some((a: any) => a.targetId === u1.id && a.adminEmail === ad.email)).toBe(true);
  });
});

describe("who may change whom", () => {
  it("a plain admin can disable/enable normal users but cannot change roles or touch admins", async () => {
    expect((await call(ad, "PATCH", `/users/${u2.id}`, { role: "admin" })).status).toBe(403);
    expect((await call(ad, "PATCH", `/users/${sa.id}`, { isActive: false })).status).toBe(403);
    expect((await call(ad, "PATCH", `/users/${u2.id}`, { isActive: false })).status).toBe(200);
    expect((await call(ad, "PATCH", `/users/${u2.id}`, { isActive: true })).status).toBe(200);
  });
  it("a super-admin can promote and demote, but not themselves; bad bodies are rejected", async () => {
    expect((await call(sa, "PATCH", `/users/${u2.id}`, { role: "admin" })).status).toBe(200);
    expect((await (await call(sa, "GET", `/users/${u2.id}`)).json()).role).toBe("admin");
    expect((await call(sa, "PATCH", `/users/${u2.id}`, { role: "user" })).status).toBe(200);
    expect((await call(sa, "PATCH", `/users/${sa.id}`, { role: "user" })).status).toBe(400);
    expect((await call(sa, "PATCH", `/users/${sa.id}`, { isActive: false })).status).toBe(400);
    for (const bad of [{}, { role: "root" }, { isActive: "yes" }]) expect((await call(sa, "PATCH", `/users/${u2.id}`, bad)).status).toBe(400);
    expect((await call(sa, "PATCH", "/users/nope", { isActive: false })).status).toBe(404);
  });
  it("a super-admin can demote another super-admin while one remains", async () => {
    const other = await account("super2", "super-admin");
    expect((await call(sa, "PATCH", `/users/${other.id}`, { role: "admin" })).status).toBe(200);
  });
});

describe("disabling an account", () => {
  it("signs the user out at once, blocks new sign-ins, and re-enabling restores access", async () => {
    const t = await account("victim"); expect((await app.request("/v1/me", { headers: t.h })).status).toBe(200);
    const r = await (await call(ad, "PATCH", `/users/${t.id}`, { isActive: false })).json(); expect(r).toMatchObject({ ok: true, sessionsRevoked: 1 });
    expect((await app.request("/v1/me", { headers: t.h })).status).toBe(401); // existing session is gone
    const signIn = await app.request("/api/auth/sign-in/email", { method: "POST", headers: jx(), body: JSON.stringify({ email: t.email, password: "correct-horse-battery" }) });
    expect(signIn.status).toBe(403); expect(await signIn.text()).toMatch(/disabled/i);
    expect((await call(ad, "PATCH", `/users/${t.id}`, { isActive: true })).status).toBe(200);
    expect((await app.request("/api/auth/sign-in/email", { method: "POST", headers: jx(), body: JSON.stringify({ email: t.email, password: "correct-horse-battery" }) })).status).toBe(200);
  });
  it("a still-valid session of a disabled account is refused too (account_disabled)", async () => {
    const t = await account("ghost"); await db.execute(sql`insert into profile (user_id, is_active) values (${t.id}, false) on conflict (user_id) do update set is_active = false`);
    const r = await app.request("/v1/me", { headers: t.h }); expect(r.status).toBe(403); expect(await r.json()).toEqual({ error: "account_disabled" });
  });
  it("revoke-sessions signs a user out without disabling them", async () => {
    const t = await account("revoke"); const r = await (await call(ad, "POST", `/users/${t.id}/revoke-sessions`)).json(); expect(r).toEqual({ ok: true, revoked: 1 });
    expect((await app.request("/v1/me", { headers: t.h })).status).toBe(401);
    expect((await app.request("/api/auth/sign-in/email", { method: "POST", headers: jx(), body: JSON.stringify({ email: t.email, password: "correct-horse-battery" }) })).status).toBe(200);
  });
});

describe("deleting users", () => {
  it("needs a super-admin and the exact email; never deletes admins or yourself; removes everything linked", async () => {
    const t = await account("doomed"); const { chatId } = await ask(t, "to be deleted");
    expect((await call(sa, "DELETE", `/users/${t.id}`, { confirmEmail: "wrong@example.test" })).status).toBe(400);
    expect((await call(sa, "DELETE", `/users/${t.id}`, {})).status).toBe(400);
    expect((await call(sa, "DELETE", `/users/${ad.id}`, { confirmEmail: ad.email })).status).toBe(400);
    expect((await call(sa, "DELETE", `/users/${sa.id}`, { confirmEmail: sa.email })).status).toBe(400);
    expect((await call(sa, "DELETE", `/users/${t.id}`, { confirmEmail: t.email.toUpperCase() })).status).toBe(200); // email match is case-insensitive
    expect((await db.select().from(user).where(eq(user.id, t.id)))).toHaveLength(0);
    expect((await call(sa, "GET", `/chats/${chatId}`)).status).toBe(404);
    expect((await call(sa, "DELETE", `/users/${t.id}`, { confirmEmail: t.email })).status).toBe(404);
    const a = await (await call(sa, "GET", "/audit?action=delete_user")).json(); expect(a.items[0]).toMatchObject({ action: "delete_user", targetId: t.id, adminEmail: sa.email });
  });
});

describe("conversations", () => {
  it("search by text (literal %/_), user, rating and source; detail is a full audited transcript", async () => {
    const needle = `zq${tag}`;
    const u3 = await account("chatter"); // u2 was signed out by the earlier disable test
    const c1 = await ask(u1, `${needle} about patience`); const c2 = await ask(u3, "something else entirely");
    const found = await (await call(ad, "GET", `/chats?q=${needle}`)).json(); expect(found.total).toBe(1); expect(found.items[0]).toMatchObject({ id: c1.chatId, user_email: u1.email, messages: 2, legacy: false, has_down: false });
    expect((await (await call(ad, "GET", `/chats?q=${needle}%25`)).json()).total).toBe(0);
    expect((await (await call(ad, "GET", `/chats?userId=${u3.id}`)).json()).items.map((i: any) => i.id)).toEqual([c2.chatId]);
    expect((await (await call(ad, "GET", `/chats?q=${needle}&source=legacy`)).json()).total).toBe(0);
    // a thumbs-down makes the chat findable by rating
    await app.request(`/v1/messages/${c1.messageId}/feedback`, { method: "PUT", headers: u1.h, body: JSON.stringify({ rating: -1, reason: "wrong" }) });
    expect((await (await call(ad, "GET", `/chats?q=${needle}&rated=down`)).json()).total).toBe(1); expect((await (await call(ad, "GET", `/chats?q=${needle}&rated=up`)).json()).total).toBe(0);
    const d = await (await call(ad, "GET", `/chats/${c1.chatId}`)).json();
    expect(d.chat).toMatchObject({ id: c1.chatId, user_email: u1.email }); expect(d.messages.map((m: any) => m.role)).toEqual(["user", "assistant"]);
    const ans = d.messages[1]; expect(ans).toMatchObject({ model: "m", input_tokens: 10, latency_ms: 900, first_token_ms: 300, tool_calls: 1, retrieval: "pre" }); expect(ans.feedback[0]).toMatchObject({ rating: -1, reason: "wrong", status: "open" });
    const audit = await (await call(sa, "GET", "/audit?action=view_chat")).json(); expect(audit.items.some((x: any) => x.targetId === c1.chatId && x.adminEmail === ad.email && x.detail.owner === u1.id)).toBe(true);
    expect((await call(ad, "GET", "/chats/nope")).status).toBe(404);
  });
});

describe("report triage", () => {
  it("resolve or dismiss with a note; filter by status; validation", async () => {
    const u = await account("reporter"); const { messageId } = await ask(u, `report me ${tag}`);
    await app.request(`/v1/messages/${messageId}/feedback`, { method: "PUT", headers: u.h, body: JSON.stringify({ rating: -1, reason: "bad ruling" }) });
    const open = await (await call(ad, "GET", "/reports?status=open")).json(); const mine = open.items.find((i: any) => i.messageId === messageId);
    expect(mine).toMatchObject({ reason: "bad ruling", status: "open", userEmail: u.email, regenerated: false }); expect(mine.question).toContain("report me");
    expect((await call(ad, "PATCH", `/reports/${mine.id}`, { status: "resolved", note: "Corrected the source" })).status).toBe(200);
    expect((await (await call(ad, "GET", "/reports?status=open")).json()).items.some((i: any) => i.id === mine.id)).toBe(false);
    const res = (await (await call(ad, "GET", "/reports?status=resolved")).json()).items.find((i: any) => i.id === mine.id); expect(res).toMatchObject({ status: "resolved", adminNote: "Corrected the source" }); expect(res.resolvedAt).toBeTruthy();
    expect((await call(ad, "PATCH", `/reports/${mine.id}`, { status: "open" })).status).toBe(200); // can be reopened
    expect((await (await call(ad, "GET", "/reports?status=all")).json()).items.some((i: any) => i.id === mine.id)).toBe(true);
    expect((await call(ad, "PATCH", `/reports/${mine.id}`, { status: "weird" })).status).toBe(400); expect((await call(ad, "PATCH", "/reports/99999999", { status: "dismissed" })).status).toBe(404); expect((await call(ad, "GET", "/reports?status=nope")).status).toBe(400);
  });
});

describe("insights, stats and system health", () => {
  it("insights summarise language mix, citations, hours, tools and quality", async () => {
    await ask(u1, "Hajj kora foroj er dolil daw?"); await ask(u1, "ধৈর্য সম্পর্কে কী বলে?");
    const i = await (await call(ad, "GET", "/insights?days=7")).json();
    expect(i.languageMix.banglish).toBeGreaterThanOrEqual(1); expect(i.languageMix.bengaliScript).toBeGreaterThanOrEqual(1); expect(i.topCited[0]).toHaveProperty("ref");
    expect(i.hourly.every((h: any) => h.hour >= 0 && h.hour < 24)).toBe(true); expect(i.activeUsers.dau).toBeGreaterThanOrEqual(1); expect(i.quality.answers).toBeGreaterThanOrEqual(1); expect(Array.isArray(i.toolUsage)).toBe(true);
  });
  it("stats expose the new open-report counter and user totals", async () => { const s = await (await call(ad, "GET", "/stats?days=7")).json(); expect(s.feedback).toHaveProperty("open_reports"); expect(s.users.total).toBeGreaterThan(0); expect(s.performance.answers).toBeGreaterThanOrEqual(1); });
  it("system reports server, database, retrieval, config, mail, admins, warnings and recent errors", async () => {
    _clearErrors(); recordError("test", new Error(`something broke ${tag}`));
    const s = await (await call(ad, "GET", "/system")).json();
    expect(s.server.uptimeSec).toBeGreaterThanOrEqual(0); expect(s.server.node).toMatch(/^v\d+/); expect(s.db.counts.users).toBeGreaterThan(300); expect(s.db.embeddedPassages).toBeGreaterThan(0); expect(s.db.sources.length).toBeGreaterThan(5);
    expect(s.config).toHaveProperty("model"); expect(s.mail).toHaveProperty("configured"); expect(s.admins.some((a: any) => a.email === sa.email)).toBe(true);
    expect(s.errors[0]).toMatchObject({ source: "test" }); expect(s.errors[0].message).toContain(tag);
    expect(Array.isArray(s.warnings)).toBe(true);
  });
  it("warns about placeholder admin addresses (the legacy admin@example.com)", async () => {
    const s = await (await call(sa, "GET", "/system")).json(); const legacy = s.admins.find((a: any) => a.email === "admin@example.com");
    if (legacy?.isActive) expect(s.warnings.some((w: any) => w.level === "error" && /admin@example\.com/.test(w.message))).toBe(true);
  });
});

describe("settings", () => {
  it("validates values and keys; only super-admins write; changes are audited with before/after", async () => {
    const g = await (await call(ad, "GET", "/settings")).json(); expect(g.chat_daily_limit).toMatchObject({ kind: "int", min: 1, max: 10000 }); expect(Object.keys(g)).toEqual(Object.keys(SETTING_DEFS));
    for (const bad of [{ chat_daily_limit: 0 }, { chat_daily_limit: 1.5 }, { chat_daily_limit: "9" }, { signups_enabled: "no" }, { maintenance_message: "x".repeat(301) }, { nope: 1 }, {}]) expect((await call(sa, "PUT", "/settings", bad)).status, JSON.stringify(bad)).toBe(400);
    expect(await (await call(sa, "PUT", "/settings", { chat_daily_limit: 7, maintenance_message: "  Back at 5pm  " })).json()).toEqual({ ok: true, changed: ["chat_daily_limit", "maintenance_message"] });
    expect((await (await call(sa, "GET", "/settings")).json()).maintenance_message.value).toBe("Back at 5pm");
    expect((await (await call(sa, "PUT", "/settings", { chat_daily_limit: 7 })).json()).changed).toEqual([]); // unchanged value: no audit noise
    const a = (await (await call(sa, "GET", "/audit?action=change_settings")).json()).items[0]; expect(a.detail.chat_daily_limit).toEqual({ from: 100, to: 7 });
  });
  it("the banner is public and reflects the maintenance message", async () => {
    await call(sa, "PUT", "/settings", { maintenance_message: "Scheduled maintenance tonight" });
    expect(await (await app.request("/v1/site-banner", { headers: jx() })).json()).toEqual({ message: "Scheduled maintenance tonight" });
    await call(sa, "PUT", "/settings", { maintenance_message: "" }); expect((await (await app.request("/v1/site-banner", { headers: jx() })).json()).message).toBe("");
  });
  it("the daily question limit takes effect immediately", async () => {
    await call(sa, "PUT", "/settings", { chat_daily_limit: 2 });
    const t = await account("limited"); const q = () => app.request("/v1/chat/stream", { method: "POST", headers: t.h, body: JSON.stringify({ message: "hi", locale: "en" }) });
    expect((await q()).status).toBe(200); expect((await q()).status).toBe(200); expect((await q()).status).toBe(429);
    await call(sa, "PUT", "/settings", { chat_daily_limit: 100 });
  });
  it("closing sign-ups blocks new accounts but not existing users", async () => {
    await call(sa, "PUT", "/settings", { signups_enabled: false });
    const r = await app.request("/api/auth/sign-up/email", { method: "POST", headers: jx(), body: JSON.stringify({ email: `${tag}-late@example.test`, password: "correct-horse-battery", name: "Late" }) });
    created.push(`${tag}-late@example.test`); expect(r.status).toBe(403); expect(await r.text()).toMatch(/closed/i);
    expect((await app.request("/api/auth/sign-in/email", { method: "POST", headers: jx(), body: JSON.stringify({ email: u1.email, password: "correct-horse-battery" }) })).status).toBe(200);
    await call(sa, "PUT", "/settings", { signups_enabled: true });
    expect((await app.request("/api/auth/sign-up/email", { method: "POST", headers: jx(), body: JSON.stringify({ email: `${tag}-late@example.test`, password: "correct-horse-battery", name: "Late" }) })).status).toBe(200);
  });
  it("validateSetting accepts only well-formed values", () => { expect(validateSetting("chat_daily_limit", 10)).toEqual({ ok: true, value: 10 }); expect(validateSetting("signups_enabled", false)).toEqual({ ok: true, value: false }); expect(validateSetting("maintenance_message", " hi ")).toEqual({ ok: true, value: "hi" }); expect(validateSetting("voice_hourly_limit", 5000).ok).toBe(false); expect(validateSetting("bogus", 1).ok).toBe(false); });
  it("database-backed settings persist across instances and fall back to defaults", async () => {
    const a = createSettings(db, 0); await a.set("voice_hourly_limit", 61, sa.id);
    try { const b = createSettings(db, 0); await b.refresh(); expect(b.get<number>("voice_hourly_limit")).toBe(61); expect(b.get<boolean>("signups_enabled")).toBe(true); }
    finally { await db.execute(sql`delete from setting where key = 'voice_hourly_limit'`); }
  });
});

describe("audit log", () => {
  it("lists newest first with admin names, filters by action, and paginates", async () => {
    const all = await (await call(sa, "GET", "/audit?pageSize=5")).json(); expect(all.items.length).toBeLessThanOrEqual(5); expect(all.total).toBeGreaterThan(5);
    const ids = all.items.map((i: any) => i.id); expect(ids).toEqual([...ids].sort((x: number, y: number) => y - x));
    const only = await (await call(sa, "GET", "/audit?action=disable_user")).json(); expect(only.items.every((i: any) => i.action === "disable_user")).toBe(true); expect(only.items[0].detail).toMatchObject({ isActive: false });
    expect((await call(sa, "GET", "/audit?page=0")).status).toBe(400);
  });
});
