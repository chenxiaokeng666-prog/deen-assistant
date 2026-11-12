import { Hono } from "hono";
import { z } from "zod";
import { adminAudit, and, chat, desc, eq, feedback, legacyAgentChat, message, profile, session, sql, user, type Db } from "@deen/db";
import { detectLocale } from "@deen/shared";
import { indexStatus } from "@deen/ai";
import { recentErrors } from "./errors.js";
import { mailStatus } from "./mail.js";
import { SETTING_DEFS, validateSetting, type Settings } from "./settings.js";

type AdminEnv = { Variables: { userId: string; role: string } };
const ROLES = ["user", "admin", "super-admin"] as const;
const esc = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);
const isPlaceholderEmail = (e: string | null) => !!e && (/@example\.(com|org|net|test)$/i.test(e) || /@legacy\.invalid$/i.test(e));

export async function logAudit(db: Db, adminId: string, action: string, targetType?: string, targetId?: string, detail?: Record<string, unknown>) {
  await db.insert(adminAudit).values({ adminId, action, targetType: targetType ?? null, targetId: targetId ?? null, detail: detail ?? null });
}

const page = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(25) });
const where = (conds: ReturnType<typeof sql>[]) => (conds.length ? sql`where ${sql.join(conds, sql` and `)}` : sql``);
const rowsOf = async (db: Db, q: ReturnType<typeof sql>) => (await db.execute(q)).rows as any[];

/** Mounts /admin/* under the authenticated router. Everything here requires role admin or super-admin; destructive actions need super-admin. */
export function registerAdmin(authed: Hono<any>, deps: { db: Db; settings: Settings; startedAt: number }) {
  const { db, settings } = deps;
  const admin = new Hono<AdminEnv>();
  admin.use("*", async (c, next) => {
    if (c.get("role") !== "admin" && c.get("role") !== "super-admin") return c.json({ error: "forbidden" }, 403);
    await next();
  });
  const isSuper = (c: { get(k: "role"): string }) => c.get("role") === "super-admin";

  // ---------------- overview ----------------
  admin.get("/stats", async (c) => {
    const days = Math.min(365, Math.max(1, Number(c.req.query("days")) || 30));
    const since = sql`now() - (${days} || ' days')::interval`;
    const one = async (q: ReturnType<typeof sql>) => (await rowsOf(db, q))[0] ?? {};
    const perDay = await rowsOf(db, sql`select to_char(date_trunc('day', created_at), 'YYYY-MM-DD') as day, count(*) filter (where role='user')::int as questions, count(*) filter (where role='assistant')::int as answers from message where created_at > ${since} group by 1 order by 1`);
    const performance = await one(sql`select count(*)::int as answers, round(avg(latency_ms))::int as avg_latency_ms, (percentile_cont(.5) within group (order by latency_ms))::int as p50_latency_ms, (percentile_cont(.9) within group (order by latency_ms))::int as p90_latency_ms, (percentile_cont(.5) within group (order by first_token_ms))::int as p50_first_token_ms, (percentile_cont(.9) within group (order by first_token_ms))::int as p90_first_token_ms, coalesce(sum(input_tokens),0)::bigint as input_tokens, coalesce(sum(output_tokens),0)::bigint as output_tokens from message where role='assistant' and latency_ms is not null and created_at > ${since}`);
    const retrievalModes = await rowsOf(db, sql`select coalesce(retrieval,'unknown') as retrieval, count(*)::int as n from message where role='assistant' and latency_ms is not null and created_at > ${since} group by 1`);
    const fb = await one(sql`select count(*) filter (where rating=1)::int as up, count(*) filter (where rating=-1)::int as down, count(*) filter (where rating=-1 and status='open')::int as open_reports from feedback where created_at > ${since}`);
    const users = await one(sql`select count(*)::int as total, count(*) filter (where created_at > ${since})::int as new_in_window, count(*) filter (where id not like 'lg\\_%')::int as native from "user"`);
    // A question is unanswered when the next visible message in its chat is not an assistant answer.
    const unanswered = await one(sql`select count(*)::int as n from message q where q.role='user' and q.created_at > ${since} and coalesce((select n.role from message n where n.chat_id = q.chat_id and n.id > q.id and n.superseded_at is null order by n.id limit 1), 'none') <> 'assistant'`);
    return c.json({ days, perDay, performance, retrievalModes, feedback: fb, users, unansweredQuestions: unanswered.n ?? 0 });
  });

  // ---------------- users ----------------
  const SORTS: Record<string, string> = { created: "u.created_at", activity: "last_activity", chats: "chats", questions: "questions", name: "lower(u.name)", email: "lower(u.email)" };
  admin.get("/users", async (c) => {
    const q = page.extend({ q: z.string().max(100).optional(), role: z.enum(ROLES).optional(), status: z.enum(["active", "disabled"]).optional(), source: z.enum(["legacy", "new"]).optional(), sort: z.string().default("created"), order: z.enum(["asc", "desc"]).default("desc") }).safeParse(c.req.query());
    if (!q.success) return c.json({ error: "invalid_request" }, 400);
    const { q: text, role, status, source, sort, order, page: pg, pageSize } = q.data;
    const conds: ReturnType<typeof sql>[] = [];
    if (text) conds.push(sql`(u.email ilike ${`%${esc(text)}%`} or u.name ilike ${`%${esc(text)}%`})`);
    if (role) conds.push(sql`coalesce(p.role,'user') = ${role}`);
    if (status) conds.push(sql`coalesce(p.is_active,true) = ${status === "active"}`);
    if (source) conds.push(source === "legacy" ? sql`u.id like 'lg\\_%'` : sql`u.id not like 'lg\\_%'`);
    const w = where(conds), orderBy = sql.raw(`${SORTS[sort] ?? SORTS.created} ${order === "asc" ? "asc" : "desc"} nulls last`);
    const total = (await rowsOf(db, sql`select count(*)::int as n from "user" u left join profile p on p.user_id = u.id ${w}`))[0].n as number;
    const items = await rowsOf(db, sql`
      select u.id, u.name, u.email, u.image, u.created_at, coalesce(p.role,'user') as role, coalesce(p.is_active,true) as is_active, (u.id like 'lg\\_%') as legacy,
        (select coalesce(json_agg(a.provider_id), '[]'::json) from account a where a.user_id = u.id) as providers,
        (select count(*) from chat ch where ch.user_id = u.id)::int as chats,
        (select count(*) from message m join chat ch on ch.id = m.chat_id where ch.user_id = u.id and m.role = 'user')::int as questions,
        greatest((select max(s.updated_at) from session s where s.user_id = u.id), (select max(m.created_at) from message m join chat ch on ch.id = m.chat_id where ch.user_id = u.id and m.role='user')) as last_activity
      from "user" u left join profile p on p.user_id = u.id ${w} order by ${orderBy} limit ${pageSize} offset ${(pg - 1) * pageSize}`);
    return c.json({ total, page: pg, pageSize, items: items.map((r) => ({ ...r, placeholderEmail: isPlaceholderEmail(r.email) })) });
  });

  admin.get("/users/:id", async (c) => {
    const id = c.req.param("id");
    const [u] = await rowsOf(db, sql`select u.id, u.name, u.email, u.image, u.email_verified, u.created_at, (u.id like 'lg\\_%') as legacy, p.role, p.is_active, p.locale, p.madhhab, p.gender, p.address, p.place_name, p.reciter, p.phone, p.legacy_id,
        (select coalesce(json_agg(a.provider_id), '[]'::json) from account a where a.user_id = u.id) as providers,
        (select count(*) from session s where s.user_id = u.id and s.expires_at > now())::int as active_sessions,
        (select max(s.updated_at) from session s where s.user_id = u.id) as last_session,
        (select count(*) from chat ch where ch.user_id = u.id)::int as chats,
        (select count(*) from message m join chat ch on ch.id = m.chat_id where ch.user_id = u.id and m.role='user')::int as questions,
        (select count(*) from feedback f where f.user_id = u.id and f.rating = 1)::int as thumbs_up,
        (select count(*) from feedback f where f.user_id = u.id and f.rating = -1)::int as thumbs_down,
        (select count(*) from bookmark b where b.user_id = u.id)::int as bookmarks,
        (select count(*) from hifz_card h where h.user_id = u.id)::int as hifz_cards,
        (select count(*) from legacy_agent_chat l where l.user_id = u.id)::int as legacy_agent_chats
      from "user" u left join profile p on p.user_id = u.id where u.id = ${id}`);
    if (!u) return c.json({ error: "not_found" }, 404);
    const recentChats = await rowsOf(db, sql`select ch.id, ch.title, ch.created_at, (select count(*) from message m where m.chat_id = ch.id and m.superseded_at is null)::int as messages from chat ch where ch.user_id = ${id} order by ch.created_at desc limit 10`);
    await logAudit(db, c.get("userId"), "view_user", "user", id);
    return c.json({ ...u, role: u.role ?? "user", is_active: u.is_active ?? true, placeholderEmail: isPlaceholderEmail(u.email), recentChats });
  });

  admin.patch("/users/:id", async (c) => {
    const id = c.req.param("id"), me = c.get("userId");
    const b = z.object({ role: z.enum(ROLES).optional(), isActive: z.boolean().optional() }).refine((x) => x.role !== undefined || x.isActive !== undefined).safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: "invalid_request" }, 400);
    const [t] = await db.select({ id: user.id, role: profile.role, active: profile.isActive }).from(user).leftJoin(profile, eq(profile.userId, user.id)).where(eq(user.id, id));
    if (!t) return c.json({ error: "not_found" }, 404);
    const targetRole = t.role ?? "user";
    if (id === me) return c.json({ error: "cannot_change_own_account" }, 400);
    // Only a super-admin may touch other admins or change anyone's role
    if ((targetRole !== "user" || (b.data.role && b.data.role !== "user")) && !isSuper(c)) return c.json({ error: "super_admin_required" }, 403);
    if (b.data.role !== undefined && !isSuper(c)) return c.json({ error: "super_admin_required" }, 403);
    // Never leave the system without an active super-admin
    const losesSuper = targetRole === "super-admin" && ((b.data.role && b.data.role !== "super-admin") || b.data.isActive === false);
    if (losesSuper) {
      const n = (await rowsOf(db, sql`select count(*)::int as n from profile where role = 'super-admin' and is_active = true and user_id <> ${id}`))[0].n as number;
      if (n < 1) return c.json({ error: "last_super_admin" }, 400);
    }
    const set: Record<string, unknown> = {};
    if (b.data.role !== undefined) set.role = b.data.role;
    if (b.data.isActive !== undefined) set.isActive = b.data.isActive;
    await db.insert(profile).values({ userId: id, ...set }).onConflictDoUpdate({ target: profile.userId, set });
    let revoked = 0;
    if (b.data.isActive === false) revoked = (await db.delete(session).where(eq(session.userId, id)).returning({ id: session.id })).length; // disabled users are signed out immediately
    await logAudit(db, me, b.data.isActive !== undefined ? (b.data.isActive ? "enable_user" : "disable_user") : "change_role", "user", id, { ...b.data, from: { role: targetRole, isActive: t.active ?? true }, sessionsRevoked: revoked });
    return c.json({ ok: true, sessionsRevoked: revoked });
  });

  admin.post("/users/:id/revoke-sessions", async (c) => {
    const id = c.req.param("id");
    const n = (await db.delete(session).where(eq(session.userId, id)).returning({ id: session.id })).length;
    await logAudit(db, c.get("userId"), "revoke_sessions", "user", id, { revoked: n });
    return c.json({ ok: true, revoked: n });
  });

  admin.delete("/users/:id", async (c) => {
    if (!isSuper(c)) return c.json({ error: "super_admin_required" }, 403);
    const id = c.req.param("id"), me = c.get("userId");
    const b = z.object({ confirmEmail: z.string() }).safeParse(await c.req.json().catch(() => null));
    const [t] = await db.select({ email: user.email, role: profile.role }).from(user).leftJoin(profile, eq(profile.userId, user.id)).where(eq(user.id, id));
    if (!t) return c.json({ error: "not_found" }, 404);
    if (id === me || (t.role ?? "user") !== "user") return c.json({ error: "cannot_delete_admins" }, 400);
    if (!b.success || b.data.confirmEmail.trim().toLowerCase() !== t.email.toLowerCase()) return c.json({ error: "confirmation_mismatch" }, 400);
    await db.delete(legacyAgentChat).where(eq(legacyAgentChat.userId, id));
    await db.delete(user).where(eq(user.id, id)); // cascades to chats, messages, bookmarks, Hifz, feedback, sessions
    await logAudit(db, me, "delete_user", "user", id, { email: t.email });
    return c.json({ ok: true });
  });

  // ---------------- conversations ----------------
  admin.get("/chats", async (c) => {
    const q = page.extend({ q: z.string().max(100).optional(), userId: z.string().max(64).optional(), rated: z.enum(["up", "down"]).optional(), source: z.enum(["legacy", "new"]).optional() }).safeParse(c.req.query());
    if (!q.success) return c.json({ error: "invalid_request" }, 400);
    const { q: text, userId, rated, source, page: pg, pageSize } = q.data;
    const conds: ReturnType<typeof sql>[] = [];
    if (text) conds.push(sql`(ch.title ilike ${`%${esc(text)}%`} or exists (select 1 from message m where m.chat_id = ch.id and m.content ilike ${`%${esc(text)}%`}))`);
    if (userId) conds.push(sql`ch.user_id = ${userId}`);
    if (rated) conds.push(sql`exists (select 1 from feedback f join message m on m.id = f.message_id where m.chat_id = ch.id and f.rating = ${rated === "up" ? 1 : -1})`);
    if (source) conds.push(source === "legacy" ? sql`ch.id like 'lgc\\_%'` : sql`ch.id not like 'lgc\\_%'`);
    const w = where(conds);
    const total = (await rowsOf(db, sql`select count(*)::int as n from chat ch ${w}`))[0].n as number;
    const items = await rowsOf(db, sql`
      select ch.id, ch.title, ch.created_at, u.id as user_id, u.name as user_name, u.email as user_email, (ch.id like 'lgc\\_%') as legacy,
        (select count(*) from message m where m.chat_id = ch.id and m.superseded_at is null)::int as messages,
        (select max(m.created_at) from message m where m.chat_id = ch.id) as last_at,
        exists (select 1 from feedback f join message m on m.id = f.message_id where m.chat_id = ch.id and f.rating = -1) as has_down,
        exists (select 1 from feedback f join message m on m.id = f.message_id where m.chat_id = ch.id and f.rating = 1) as has_up
      from chat ch join "user" u on u.id = ch.user_id ${w} order by last_at desc nulls last limit ${pageSize} offset ${(pg - 1) * pageSize}`);
    return c.json({ total, page: pg, pageSize, items });
  });

  admin.get("/chats/:id", async (c) => {
    const id = c.req.param("id");
    const [ch] = await rowsOf(db, sql`select ch.id, ch.title, ch.created_at, u.id as user_id, u.name as user_name, u.email as user_email from chat ch join "user" u on u.id = ch.user_id where ch.id = ${id}`);
    if (!ch) return c.json({ error: "not_found" }, 404);
    const msgs = await rowsOf(db, sql`select m.id, m.role, m.content, m.citations, m.followups, m.audio, m.model, m.input_tokens, m.output_tokens, m.latency_ms, m.first_token_ms, m.tool_calls, m.retrieval, m.superseded_at, m.created_at from message m where m.chat_id = ${id} order by m.id`);
    const fb = msgs.length ? await rowsOf(db, sql`select f.id, f.message_id, f.rating, f.reason, f.status, f.admin_note, f.created_at from feedback f where f.message_id in (select id from message where chat_id = ${id}) order by f.created_at`) : [];
    // Reading a user's conversation is sensitive: it is always logged (and disclosed in the privacy policy).
    await logAudit(db, c.get("userId"), "view_chat", "chat", id, { owner: ch.user_id });
    return c.json({ chat: ch, messages: msgs.map((m) => ({ ...m, feedback: fb.filter((f) => f.message_id === m.id) })) });
  });

  // ---------------- reports (thumbs-down triage) ----------------
  admin.get("/reports", async (c) => {
    const q = page.extend({ status: z.enum(["open", "resolved", "dismissed", "all"]).default("open") }).safeParse(c.req.query());
    if (!q.success) return c.json({ error: "invalid_request" }, 400);
    const w = q.data.status === "all" ? sql`f.rating = -1` : sql`f.rating = -1 and f.status = ${q.data.status}`;
    const total = (await rowsOf(db, sql`select count(*)::int as n from feedback f where ${w}`))[0].n as number;
    const items = await rowsOf(db, sql`select f.id, f.created_at as "createdAt", f.reason, f.status, f.admin_note as "adminNote", f.resolved_at as "resolvedAt", m.id as "messageId", m.chat_id as "chatId", m.content as answer, m.citations, (m.superseded_at is not null) as regenerated, m.model,
        (select q.content from message q where q.chat_id = m.chat_id and q.role = 'user' and q.id < m.id order by q.id desc limit 1) as question, u.email as "userEmail", u.name as "userName"
      from feedback f join message m on m.id = f.message_id join chat ch on ch.id = m.chat_id join "user" u on u.id = f.user_id where ${w} order by f.created_at desc limit ${q.data.pageSize} offset ${(q.data.page - 1) * q.data.pageSize}`);
    return c.json({ total, page: q.data.page, pageSize: q.data.pageSize, items });
  });
  admin.patch("/reports/:id", async (c) => {
    const id = Number(c.req.param("id"));
    const b = z.object({ status: z.enum(["open", "resolved", "dismissed"]), note: z.string().trim().max(1000).optional() }).safeParse(await c.req.json().catch(() => null));
    if (!Number.isInteger(id) || !b.success) return c.json({ error: "invalid_request" }, 400);
    const done = b.data.status !== "open";
    const r = await db.update(feedback).set({ status: b.data.status, adminNote: b.data.note ?? null, resolvedAt: done ? new Date() : null, resolvedBy: done ? c.get("userId") : null }).where(eq(feedback.id, id)).returning({ id: feedback.id });
    if (!r.length) return c.json({ error: "not_found" }, 404);
    await logAudit(db, c.get("userId"), "triage_report", "feedback", String(id), { status: b.data.status });
    return c.json({ ok: true });
  });

  // ---------------- insights ----------------
  admin.get("/insights", async (c) => {
    const days = Math.min(365, Math.max(1, Number(c.req.query("days")) || 30));
    const since = sql`now() - (${days} || ' days')::interval`;
    const qs = await rowsOf(db, sql`select m.content from message m where m.role = 'user' and m.created_at > ${since} order by m.id desc limit 5000`);
    const mix = { english: 0, bengaliScript: 0, banglish: 0, arabic: 0 };
    for (const r of qs) { const t = r.content as string; const l = detectLocale(t); if (l === "en") mix.english++; else if (l === "ar") mix.arabic++; else if (/[ঀ-৿]/.test(t)) mix.bengaliScript++; else mix.banglish++; }
    const topCited = await rowsOf(db, sql`select r as ref, count(*)::int as n from message m, jsonb_array_elements_text(m.citations) r where m.role = 'assistant' and m.created_at > ${since} group by 1 order by 2 desc limit 15`);
    const topQuestions = await rowsOf(db, sql`select lower(trim(content)) as question, count(*)::int as n from message where role = 'user' and created_at > ${since} and length(content) between 4 and 200 group by 1 having count(*) > 1 order by 2 desc limit 15`);
    const hourly = await rowsOf(db, sql`select extract(hour from created_at at time zone 'Asia/Dhaka')::int as hour, count(*)::int as n from message where role = 'user' and created_at > ${since} group by 1 order by 1`);
    const toolUsage = await rowsOf(db, sql`select coalesce(tool_calls, 0)::int as tool_calls, coalesce(retrieval, 'unknown') as retrieval, count(*)::int as n from message where role = 'assistant' and latency_ms is not null and created_at > ${since} group by 1, 2 order by 3 desc`);
    const active = (await rowsOf(db, sql`select (select count(distinct ch.user_id) from message m join chat ch on ch.id = m.chat_id where m.role='user' and m.created_at > now() - interval '1 day')::int as dau, (select count(distinct ch.user_id) from message m join chat ch on ch.id = m.chat_id where m.role='user' and m.created_at > now() - interval '7 days')::int as wau, (select count(distinct ch.user_id) from message m join chat ch on ch.id = m.chat_id where m.role='user' and m.created_at > now() - interval '30 days')::int as mau`))[0];
    const signups = await rowsOf(db, sql`select to_char(date_trunc('day', created_at), 'YYYY-MM-DD') as day, count(*)::int as n from "user" where id not like 'lg\\_%' and created_at > ${since} group by 1 order by 1`);
    const unansweredSamples = await rowsOf(db, sql`select q.id, q.chat_id as "chatId", q.content as question, q.created_at as "createdAt" from message q where q.role='user' and q.created_at > ${since} and coalesce((select n.role from message n where n.chat_id = q.chat_id and n.id > q.id and n.superseded_at is null order by n.id limit 1), 'none') <> 'assistant' order by q.id desc limit 20`);
    const quality = (await rowsOf(db, sql`select (select count(*) from message where role='assistant' and latency_ms is not null and created_at > ${since})::int as answers, (select count(*) from feedback where rating = -1 and created_at > ${since})::int as down, (select count(*) from feedback where rating = 1 and created_at > ${since})::int as up, (select round(avg(array_length(regexp_split_to_array(content, '\\s+'), 1)))::int from message where role='assistant' and latency_ms is not null and created_at > ${since}) as avg_answer_words`))[0];
    const ev = (await rowsOf(db, sql`select
        count(distinct visitor) filter (where name='visit')::int as visitors,
        count(distinct visitor) filter (where name='trial_question')::int as trial_visitors,
        count(*) filter (where name='trial_question')::int as trial_questions,
        count(distinct visitor) filter (where name='trial_blocked')::int as trial_blocked,
        count(distinct visitor) filter (where name='trial_gate_seen')::int as gate_seen,
        count(*) filter (where name='signup_click')::int as signup_clicks,
        count(*) filter (where name in ('share','chat_shared'))::int as shares,
        count(*) filter (where name='push_optin')::int as push_optins,
        count(*) filter (where name='install')::int as installs
      from event where created_at > ${since}`))[0];
    const nativeSignups = (await rowsOf(db, sql`select count(*)::int as n from "user" where id not like 'lg\\_%' and created_at > ${since}`))[0].n as number;
    const ret = async (n: number) => (await rowsOf(db, sql`
      with firsts as (select c.user_id, min(m.created_at) as f from message m join chat c on c.id = m.chat_id where m.role = 'user' group by 1)
      select count(*)::int as eligible,
        count(*) filter (where exists (select 1 from message m2 join chat c2 on c2.id = m2.chat_id where c2.user_id = firsts.user_id and m2.role = 'user' and m2.created_at >= date_trunc('day', firsts.f) + interval '1 day' and m2.created_at < date_trunc('day', firsts.f) + (${n} + 1) * interval '1 day'))::int as returned
      from firsts where f > ${since} and f <= now() - (${n} || ' days')::interval`))[0] as { eligible: number; returned: number };
    const retention = { d1: await ret(1), d7: await ret(7), d30: await ret(30) };
    const cache = (await rowsOf(db, sql`select count(*)::int as entries, coalesce(sum(hits),0)::int as hits from answer_cache`))[0];
    return c.json({ days, sampled: qs.length, funnel: { ...ev, signups: nativeSignups }, retention, cache, languageMix: mix, topCited, topQuestions, hourly, toolUsage, activeUsers: active, signupsPerDay: signups, unansweredSamples, quality });
  });

  // ---------------- system ----------------
  admin.get("/system", async (c) => {
    const n = async (t: string) => (await rowsOf(db, sql.raw(`select count(*)::int as n from "${t}"`)))[0].n as number;
    const [dbSize] = await rowsOf(db, sql`select pg_database_size(current_database())::bigint as bytes`);
    const emb = (await rowsOf(db, sql`select count(*)::int as n from passage where embedding is not null`))[0].n as number;
    const sources = await rowsOf(db, sql`select s.id, s.kind, s.language, count(p.id)::int as passages from source s left join passage p on p.source_id = s.id group by 1,2,3 order by 1`);
    const admins = await rowsOf(db, sql`select u.id, u.email, p.role, p.is_active as "isActive", (select max(s.updated_at) from session s where s.user_id = u.id) as "lastSession" from profile p join "user" u on u.id = p.user_id where p.role in ('admin','super-admin') order by p.role, u.email`);
    const mem = process.memoryUsage(); const idx = indexStatus(); const mail = mailStatus(!!process.env.SMTP_HOST && !!process.env.SMTP_USER);
    const errs = recentErrors(50);
    const warnings: { level: "warn" | "error"; message: string }[] = [];
    for (const a of admins) if (a.isActive && isPlaceholderEmail(a.email)) warnings.push({ level: "error", message: `Admin account ${a.email} uses a placeholder address and cannot receive email. Create your own admin and disable it.` });
    if (!admins.some((a) => a.role === "super-admin" && a.isActive && !isPlaceholderEmail(a.email))) warnings.push({ level: "warn", message: "No super-admin with a real email address exists." });
    if (!idx.loaded) warnings.push({ level: "error", message: "The retrieval index is not loaded: answers will be slow or fail until it finishes loading." });
    if (mail.failed > 0 && mail.lastError) warnings.push({ level: "warn", message: `Email delivery has failed ${mail.failed} time(s) since start. Last error: ${mail.lastError}` });
    if (!mail.configured) warnings.push({ level: "warn", message: "Email (SMTP) is not configured, so password-reset emails cannot be sent." });
    return c.json({
      server: { uptimeSec: Math.round((Date.now() - deps.startedAt) / 1000), node: process.version, rssMB: Math.round(mem.rss / 1048576), heapMB: Math.round(mem.heapUsed / 1048576), pid: process.pid },
      db: { sizeMB: Math.round(Number(dbSize.bytes) / 1048576), counts: { users: await n("user"), chats: await n("chat"), messages: await n("message"), feedback: await n("feedback"), passages: await n("passage"), legacyAgentChats: await n("legacy_agent_chat"), auditEntries: await n("admin_audit") }, embeddedPassages: emb, sources },
      retrieval: idx,
      config: { model: process.env.GEMINI_MODEL ?? "gemini-3.8-flash", thinking: process.env.GEMINI_THINKING ?? "low", retrievalMode: process.env.AGENT_RETRIEVAL ?? "auto", transcribeModel: process.env.GEMINI_TRANSCRIBE_MODEL ?? "gemini-3.5-flash", googleSignIn: !!process.env.GOOGLE_CLIENT_ID, githubSignIn: !!process.env.GITHUB_CLIENT_ID },
      mail, admins, warnings, errors: errs,
    });
  });

  // ---------------- settings ----------------
  admin.get("/settings", async (c) => c.json(await settings.all()));
  admin.put("/settings", async (c) => {
    if (!isSuper(c)) return c.json({ error: "super_admin_required" }, 403);
    const body = z.record(z.string(), z.unknown()).safeParse(await c.req.json().catch(() => null));
    if (!body.success || !Object.keys(body.data).length) return c.json({ error: "invalid_request" }, 400);
    const before = await settings.all(); const changes: Record<string, { from: unknown; to: unknown }> = {};
    for (const [k, v] of Object.entries(body.data)) {
      const r = validateSetting(k, v); if (!r.ok) return c.json({ error: "invalid_setting", setting: k, message: r.error }, 400);
      if ((before as any)[k].value !== r.value) changes[k] = { from: (before as any)[k].value, to: r.value };
    }
    for (const [k, ch] of Object.entries(changes)) await settings.set(k, ch.to, c.get("userId"));
    if (Object.keys(changes).length) await logAudit(db, c.get("userId"), "change_settings", "settings", undefined, changes);
    return c.json({ ok: true, changed: Object.keys(changes) });
  });

  // ---------------- answer cache ----------------
  admin.get("/cache", async (c) => c.json({ items: await rowsOf(db, sql`select key, question, locale, madhhab, hits, created_at as "createdAt", last_hit_at as "lastHitAt", left(answer, 300) as answer from answer_cache order by hits desc, created_at desc limit 100`) }));
  admin.delete("/cache", async (c) => {
    if (!isSuper(c)) return c.json({ error: "super_admin_required" }, 403);
    const key = c.req.query("key");
    const n = key ? (await db.execute(sql`delete from answer_cache where key = ${key}`)).rowCount : (await db.execute(sql`delete from answer_cache`)).rowCount;
    await logAudit(db, c.get("userId"), "purge_cache", "answer_cache", key, { removed: n ?? 0 });
    return c.json({ ok: true, removed: n ?? 0 });
  });

  // ---------------- audit log ----------------
  admin.get("/audit", async (c) => {
    const q = page.extend({ action: z.string().max(40).optional() }).safeParse(c.req.query());
    if (!q.success) return c.json({ error: "invalid_request" }, 400);
    const w = q.data.action ? sql`where a.action = ${q.data.action}` : sql``;
    const total = (await rowsOf(db, sql`select count(*)::int as n from admin_audit a ${w}`))[0].n as number;
    const items = await rowsOf(db, sql`select a.id, a.action, a.target_type as "targetType", a.target_id as "targetId", a.detail, a.created_at as "createdAt", u.email as "adminEmail", u.name as "adminName" from admin_audit a left join "user" u on u.id = a.admin_id ${w} order by a.id desc limit ${q.data.pageSize} offset ${(q.data.page - 1) * q.data.pageSize}`);
    return c.json({ total, page: q.data.page, pageSize: q.data.pageSize, items });
  });

  authed.route("/admin", admin);
}
export { SETTING_DEFS };
void and; void desc; void chat; void message;
