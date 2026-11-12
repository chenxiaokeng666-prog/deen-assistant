import { execFileSync } from "node:child_process";
import { afterAll, describe, expect, it } from "vitest";
import { account, createDb, eq, user } from "@deen/db";
import { createApp } from "./app.js";

const { db, pool } = createDb();
const app = createApp({ db });
const email = `legacy-${Date.now()}@example.test`;
let hash = "";
try { hash = execFileSync("php", ["-r", 'echo password_hash("legacy-pass-123", PASSWORD_BCRYPT);'], { encoding: "utf8" }); } catch {}

afterAll(async () => { await db.delete(user).where(eq(user.email, email)); await pool.end(); });

describe.skipIf(!hash.startsWith("$2y$"))("legacy Laravel bcrypt login", () => {
  it("signs in with a PHP-generated $2y$ hash, rejects a wrong password", async () => {
    await db.insert(user).values({ id: "t_legacy", name: "L", email, emailVerified: true });
    await db.insert(account).values({ id: "t_legacy_a", accountId: "t_legacy", providerId: "credential", userId: "t_legacy", password: hash });
    const go = (password: string) => app.request("/api/auth/sign-in/email", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost:3000" }, body: JSON.stringify({ email, password }) });
    expect((await go("legacy-pass-123")).status).toBe(200);
    expect((await go("wrong-password-1")).status).toBe(401);
  });
});
