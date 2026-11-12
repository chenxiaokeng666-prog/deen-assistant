import { afterAll, describe, expect, it } from "vitest";
import { createDb, sql, user } from "@deen/db";
import { winbackEmail, type Mailer } from "./mail.js";
import { sendWinback, winbackRecipients } from "./winback.js";

const { db, pool } = createDb();
const tag = `wb${Date.now().toString(36)}`;
afterAll(async () => { await db.execute(sql`delete from admin_audit where admin_id = ${tag}`); await db.execute(sql`delete from "user" where id like ${tag + "%"}`); await pool.end(); });

async function mk(id: string, email: string, opts: { asked?: boolean; active?: boolean; locale?: string } = {}) {
  await db.insert(user).values({ id: `${tag}${id}`, name: `Name ${id}`, email, emailVerified: true, createdAt: new Date(), updatedAt: new Date() });
  await db.execute(sql`insert into profile (user_id, locale, is_active) values (${tag + id}, ${opts.locale ?? "en"}, ${opts.active ?? true})`);
  if (opts.asked !== false) {
    await db.execute(sql`insert into chat (id, user_id, title) values (${tag + id + "c"}, ${tag + id}, 't')`);
    await db.execute(sql`insert into message (chat_id, role, content) values (${tag + id + "c"}, 'user', 'hi')`);
  }
}

describe("win-back email", () => {
  it("only targets real, active users who asked something, once", async () => {
    await mk("a", `${tag}-a@real-mail.test2.org`, { locale: "bn" }); await mk("b", `${tag}-b@real-mail.test2.org`);
    await mk("c", `${tag}-c@real-mail.test2.org`, { asked: false }); await mk("d", `${tag}-d@real-mail.test2.org`, { active: false });
    await mk("e", `${tag}-e@legacy.invalid`); await mk("f", `${tag}-f@example.com`);
    const ids = (await winbackRecipients(db)).map((r) => r.id).filter((i) => i.startsWith(tag));
    expect(ids.sort()).toEqual([`${tag}a`, `${tag}b`]);

    const sent: any[] = []; const mailer: Mailer = { send: async (m) => { sent.push(m); } };
    const mine = (await winbackRecipients(db)).filter((x) => x.id.startsWith(tag)); // never touch real users in a test
    const r = await sendWinback(db, mailer, { limit: 1, adminId: tag, recipients: mine });
    expect(r).toMatchObject({ attempted: 1, sent: 1 });
    const left = (await winbackRecipients(db)).map((x) => x.id).filter((i) => i.startsWith(tag));
    expect(left).toHaveLength(1); // the one already mailed is excluded from now on
  });
  it("records failures without marking the user as mailed, and stops after repeated failures", async () => {
    await mk("g", `${tag}-g@real-mail.test2.org`);
    const bad: Mailer = { send: async () => { throw new Error("535 bad login"); } };
    const r = await sendWinback(db, bad, { limit: 50, adminId: tag, recipients: (await winbackRecipients(db)).filter((x) => x.id.startsWith(tag)) });
    expect(r.sent).toBe(0); expect(r.failed.length).toBeGreaterThanOrEqual(1); expect(r.failed.length).toBeLessThanOrEqual(3);
    expect((await winbackRecipients(db)).some((x) => x.id === `${tag}g`)).toBe(true);
  });
  it("writes Bengali for Bengali users, English otherwise, with an opt-out line and a link", () => {
    const bn = winbackEmail("রহিম", "bn"); const en = winbackEmail("Aisha", "en");
    expect(bn.subject).toContain("দ্বীন"); expect(bn.text).toContain("আসসালামু আলাইকুম রহিম"); expect(en.subject).toBe("Deen Assistant has a new home");
    for (const m of [bn, en]) { expect(m.text).toContain("https://deenassistant.com"); expect(m.text).toContain("STOP"); expect(m.html).toContain('href="https://deenassistant.com"'); }
    expect(winbackEmail("<script>x</script>", "en").html).not.toContain("<script>");
  });
});
