import { readdirSync, readFileSync, existsSync } from "node:fs";
import { account, chat, createDb, legacyAgentChat, message, profile, user, sql } from "@deen/db";
import { legacyConn } from "./mysql.js";

const A0_CHATS = process.env.A0_CHATS ?? "/home/mahfuz/deen_assistant/tmp/chats";
const DRY = process.argv.includes("--dry");
const { db, pool } = createDb();
const my = await legacyConn();
const q = async <T = any>(s: string) => (await my.query(s))[0] as T[];

const MADHHAB: Record<string, string> = { hanafi: "hanafi", maliki: "maliki", shafi: "shafii", hanbali: "hanbali", jaafari: "jafari" };
const LOCALE = (l: string | null) => (l === "bangla" ? "bn" : l === "arabic" ? "ar" : "en");
const ts = (s: string | null) => (s ? new Date(s.replace(" ", "T") + "Z") : new Date());

// ---------- users ----------
const users = await q("select * from users order by id");
const roles = await q("select mr.model_id uid, r.name from model_has_roles mr join roles r on r.id = mr.role_id where mr.model_type like '%User'");
const roleOf = new Map<number, string>();
for (const r of roles) { const cur = roleOf.get(r.uid); if (!cur || r.name === "super-admin" || (r.name === "admin" && cur === "user")) roleOf.set(r.uid, r.name); }

const uid = (id: number) => `lg_${id}`;
let nUsers = 0, nAcc = 0, noEmail = 0;
for (const u of users) {
  const social = u.provider === "google" || u.provider === "github";
  const email = (u.email ?? `phone-${u.id}@legacy.invalid`).toLowerCase();
  if (!u.email) noEmail++;
  const name = [u.first_name, u.last_name].filter(Boolean).join(" ").trim() || email.split("@")[0]!;
  if (DRY) { nUsers++; continue; }
  await db.transaction(async (tx) => {
    await tx.insert(user).values({
      id: uid(u.id), name, email, image: u.image ?? null,
      emailVerified: social || !!u.email_verified_at,
      createdAt: ts(u.created_at), updatedAt: ts(u.updated_at),
    }).onConflictDoNothing();
    if (social && u.provider_id) {
      await tx.insert(account).values({ id: `lga_${u.id}`, accountId: String(u.provider_id), providerId: u.provider, userId: uid(u.id), createdAt: ts(u.created_at), updatedAt: ts(u.updated_at) }).onConflictDoNothing();
      nAcc++;
    } else if (u.password) {
      await tx.insert(account).values({ id: `lga_${u.id}`, accountId: uid(u.id), providerId: "credential", userId: uid(u.id), password: u.password, createdAt: ts(u.created_at), updatedAt: ts(u.updated_at) }).onConflictDoNothing();
      nAcc++;
    }
    await tx.insert(profile).values({
      userId: uid(u.id), locale: LOCALE(u.preferred_language), madhhab: MADHHAB[u.mazhab ?? ""] ?? "none",
      role: roleOf.get(u.id) ?? "user", isActive: !!u.is_active, gender: u.gender ?? null, address: u.address ?? null, phone: u.phone ?? null, legacyId: u.id,
    }).onConflictDoNothing();
  });
  nUsers++;
}
console.log(`users: ${nUsers} (${noEmail} without email got placeholder), accounts: ${nAcc}`);

// ---------- chat history -> chats (split a user's stream into conversations at gaps > 6h) ----------
const rows = await q("select id, user_id, message, response, created_at from chat_histories order by user_id, id");
const parse = (s: string | null) => { try { return s ? JSON.parse(s) : null; } catch { return null; } };
const GAP = 6 * 3600_000;
let nChats = 0, nMsgs = 0, skipped = 0;
if (!DRY) await db.execute(sql`delete from chat where id like 'lgc\\_%'`); // idempotent re-import
const byUser = new Map<number, any[]>();
for (const r of rows) (byUser.get(r.user_id) ?? byUser.set(r.user_id, []).get(r.user_id)!).push(r);
for (const [legacyUid, list] of byUser) {
  const exists = users.some((u) => u.id === legacyUid);
  if (!exists) { skipped += list.length; continue; }
  type Conv = { id: string; title: string; at: Date; msgs: { role: string; content: string; at: Date }[] };
  let cur = undefined as Conv | undefined;
  const chats: Conv[] = [];
  let last = 0;
  for (const r of list) {
    const m = parse(r.message), a = parse(r.response);
    const q_ = typeof m?.text === "string" ? m.text : null;
    if (!q_) { skipped++; continue; }
    const at = ts(r.created_at);
    if (!cur || at.getTime() - last > GAP) { cur = { id: `lgc_${legacyUid}_${chats.length + 1}`, title: q_.slice(0, 60), at, msgs: [] }; chats.push(cur); }
    last = at.getTime();
    cur.msgs.push({ role: "user", content: q_, at });
    const ans = typeof a?.message?.text === "string" ? a.message.text : null;
    if (ans) cur.msgs.push({ role: "assistant", content: ans, at: new Date(at.getTime() + 1000) });
  }
  for (const c of chats) {
    nChats++; nMsgs += c.msgs.length;
    if (DRY) continue;
    await db.transaction(async (tx) => {
      await tx.insert(chat).values({ id: c.id, userId: uid(legacyUid), title: c.title, createdAt: c.at });
      for (let i = 0; i < c.msgs.length; i += 200)
        await tx.insert(message).values(c.msgs.slice(i, i + 200).map((m) => ({ chatId: c.id, role: m.role, content: m.content, citations: [] as string[], createdAt: m.at })));
    });
  }
}
console.log(`chats: ${nChats}, messages: ${nMsgs}, skipped rows: ${skipped}`);

// ---------- Agent Zero chat dumps (verbatim) linked via cache key context_<userId> ----------
const cache = await q("select `key`, value from cache where `key` like '%context_%'");
const ctxUser = new Map<string, number>();
for (const c of cache) {
  const uidm = /context_(\d+)$/.exec(c.key), uu = /([0-9a-f]{8}-[0-9a-f-]{27})/.exec(String(c.value));
  if (uidm && uu) ctxUser.set(uu[1]!, Number(uidm[1]));
}
let nA0 = 0, linked = 0;
if (existsSync(A0_CHATS)) {
  for (const dir of readdirSync(A0_CHATS)) {
    const f = `${A0_CHATS}/${dir}/chat.json`;
    if (!existsSync(f)) continue;
    const luid = ctxUser.get(dir);
    const owner = luid && users.some((u) => u.id === luid) ? uid(luid) : null;
    if (owner) linked++;
    nA0++;
    if (DRY) continue;
    await db.insert(legacyAgentChat).values({ id: dir, userId: owner, data: JSON.parse(readFileSync(f, "utf8").replace(/\\u0000/g, "")) }).onConflictDoUpdate({ target: legacyAgentChat.id, set: { userId: owner } });
  }
}
console.log(`agent-zero chats: ${nA0} (${linked} linked to a user)${DRY ? "  [dry run, nothing written]" : ""}`);

await my.end(); await pool.end();
