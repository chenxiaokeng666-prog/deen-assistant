import { readFileSync } from "node:fs";
import mysql from "mysql2/promise";

/** Reads the legacy Laravel .env at runtime so credentials never appear in code or logs. */
export async function legacyConn() {
  const env = Object.fromEntries(
    readFileSync(process.env.LEGACY_ENV ?? "/var/www/deen_assistant_backend/.env", "utf8")
      .split("\n").filter((l) => /^[A-Z_]+=/.test(l))
      .map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")]; }));
  return mysql.createConnection({ host: env.DB_HOST, user: env.DB_USERNAME, password: env.DB_PASSWORD, database: env.DB_DATABASE, dateStrings: true });
}
