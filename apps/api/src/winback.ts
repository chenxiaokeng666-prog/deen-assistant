import { sql, type Db } from "@deen/db";
import { winbackEmail, type Mailer } from "./mail.js";

export interface Recipient { id: string; name: string; email: string; locale: string }
const PLACEHOLDER = /@(example\.(com|org|net|test)|legacy\.invalid)$/i;

/** People who really used the old site: a working address, an active account, at least one question, and not already mailed. */
export async function winbackRecipients(db: Db): Promise<Recipient[]> {
  const rows = (await db.execute(sql`
    select u.id, u.name, u.email, coalesce(p.locale, 'en') as locale from "user" u
    left join profile p on p.user_id = u.id
    where coalesce(p.is_active, true) = true
      and exists (select 1 from chat c join message m on m.chat_id = c.id and m.role = 'user' where c.user_id = u.id)
      and not exists (select 1 from admin_audit a where a.action = 'winback_email' and a.target_id = u.id)
    order by u.created_at`)).rows as unknown as Recipient[];
  return rows.filter((r) => r.email && !PLACEHOLDER.test(r.email) && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email));
}

/** Sends at most `limit` emails, one every `delayMs`, and records each in the audit log so nobody is mailed twice. */
export async function sendWinback(db: Db, mailer: Mailer, opts: { limit: number; delayMs?: number; appUrl?: string; adminId: string; recipients?: Recipient[] }) {
  const todo = (opts.recipients ?? (await winbackRecipients(db))).slice(0, opts.limit);
  let sent = 0; const failed: { email: string; error: string }[] = [];
  for (const r of todo) {
    try {
      await mailer.send({ to: r.email, ...winbackEmail(r.name, r.locale, opts.appUrl) });
      await db.execute(sql`insert into admin_audit (admin_id, action, target_type, target_id, detail) values (${opts.adminId}, 'winback_email', 'user', ${r.id}, ${JSON.stringify({ locale: r.locale })}::jsonb)`);
      sent++;
    } catch (e) { failed.push({ email: r.email, error: (e as Error).message.slice(0, 120) }); if (failed.length >= 3 && sent === 0) break; }
    if (opts.delayMs) await new Promise((res) => setTimeout(res, opts.delayMs));
  }
  return { attempted: todo.length, sent, failed };
}
