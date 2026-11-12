import { createDb } from "@deen/db";
import { createMailer } from "./mail.js";
import { sendWinback, winbackRecipients } from "./winback.js";

/** Dry run by default. `--send --limit N --admin <userId>` sends. Run with the production env: node --env-file=../../.env.production dist/winback-cli.js */
const args = process.argv.slice(2);
const val = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const { db, pool } = createDb();
const list = await winbackRecipients(db);
console.log(`eligible: ${list.length} (bn ${list.filter((r) => r.locale === "bn").length}, other ${list.filter((r) => r.locale !== "bn").length})`);
if (!args.includes("--send")) { console.log("dry run: nothing sent. Sample:", list.slice(0, 3).map((r) => `${r.name} <${r.email.replace(/^(.).*(@.*)$/, "$1***$2")}>`)); }
else {
  const mailer = createMailer(); const admin = val("--admin"); const limit = Number(val("--limit") ?? 0);
  if (!mailer || !admin || !(limit > 0)) { console.error("need SMTP configured, --admin <userId> and --limit <n>"); process.exit(1); }
  console.log(await sendWinback(db, mailer, { limit, delayMs: 2000, adminId: admin }));
}
await pool.end();
