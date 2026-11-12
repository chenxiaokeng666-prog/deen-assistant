import { afterAll, describe, expect, it } from "vitest";
import { createDb, eq, user } from "@deen/db";
import { createApp } from "./app.js";
import nodemailer from "nodemailer";
import { createMailer, resetEmail, type MailMessage } from "./mail.js";

const { db, pool } = createDb();
const sent: MailMessage[] = [];
const app = createApp({ db, mailer: { send: async (m) => { sent.push(m); } } });
const email = `reset-${Date.now()}@example.test`;
afterAll(async () => { await db.delete(user).where(eq(user.email, email)); await pool.end(); });
const J = { "content-type": "application/json", origin: "http://localhost:3000" };
const post = (path: string, body: unknown) => app.request(path, { method: "POST", headers: { ...J, "x-forwarded-for": "10.9.8.7" }, body: JSON.stringify(body) });

describe("password reset", () => {
  it("emails a single-use link, accepts a new password, and invalidates the old one and the link", async () => {
    expect((await post("/api/auth/sign-up/email", { email, password: "old-password-123", name: "Reset Tester" })).status).toBe(200);

    expect((await post("/api/auth/request-password-reset", { email, redirectTo: "/auth/reset-password" })).status).toBe(200);
    await new Promise((r) => setTimeout(r, 100)); // the send is intentionally not awaited
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe(email);
    const token = /reset-password\/([A-Za-z0-9_-]+)/.exec(sent[0]!.text)?.[1];
    expect(token).toBeTruthy();

    expect((await post("/api/auth/reset-password", { newPassword: "brand-new-pass-456", token })).status).toBe(200);
    expect((await post("/api/auth/sign-in/email", { email, password: "old-password-123" })).status).toBe(401);
    expect((await post("/api/auth/sign-in/email", { email, password: "brand-new-pass-456" })).status).toBe(200);
    expect((await post("/api/auth/reset-password", { newPassword: "another-pass-789", token })).status).not.toBe(200); // single use
  });

  it("does not reveal whether an address has an account and sends nothing for unknown users", async () => {
    const before = sent.length;
    const r = await post("/api/auth/request-password-reset", { email: `nobody-${Date.now()}@example.test`, redirectTo: "/auth/reset-password" });
    expect(r.status).toBe(200);
    await new Promise((r2) => setTimeout(r2, 100));
    expect(sent.length).toBe(before);
  });

  it("rate-limits reset requests per IP", async () => {
    let limited = 0;
    for (let i = 0; i < 8; i++) { const r = await post("/api/auth/request-password-reset", { email, redirectTo: "/auth/reset-password" }); if (r.status === 429) limited++; }
    expect(limited).toBeGreaterThan(0);
  });
});

describe("mail module", () => {
  it("is disabled without SMTP settings and builds an escaped, branded message", () => {
    expect(createMailer({})).toBeNull();
    const m = resetEmail('<b>Evil</b> "Name"', "https://deenassistant.com/api/auth/reset-password/abc?x=1&y=2");
    expect(m.html).not.toContain("<b>Evil</b>"); expect(m.html).toContain("&lt;b&gt;Evil&lt;/b&gt;");
    expect(m.text).toContain("https://deenassistant.com/api/auth/reset-password/abc?x=1&y=2");
    expect(m.subject).toContain("Deen Assistant");
  });
  it("composes a complete RFC message (From, To, subject, text + html) through the real nodemailer pipeline", async () => {
    const t = nodemailer.createTransport({ jsonTransport: true }); // builds the message but delivers nowhere
    const mailer = createMailer({ SMTP_HOST: "smtp.example.test", SMTP_USER: "u", SMTP_PASS: "p", MAIL_FROM: "Deen Assistant <noreply@example.test>" }, t)!;
    const sendMail = t.sendMail.bind(t); let captured: any;
    t.sendMail = (async (m: any) => { const info: any = await sendMail(m); captured = JSON.parse(info.message); return info; }) as any;
    await mailer.send({ to: "user@example.test", ...resetEmail("Amina", "https://deenassistant.com/api/auth/reset-password/tok?callbackURL=%2Fauth") });
    expect(captured.from.address).toBe("noreply@example.test"); expect(captured.from.name).toBe("Deen Assistant");
    expect(captured.to[0].address).toBe("user@example.test"); expect(captured.subject).toMatch(/Reset your Deen Assistant password/);
    expect(captured.text).toContain("reset-password/tok"); expect(captured.html).toContain("Choose a new password");
  });
});
