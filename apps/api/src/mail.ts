import nodemailer, { type Transporter } from "nodemailer";

export interface MailMessage { to: string; subject: string; text: string; html: string }
export interface Mailer { send(msg: MailMessage): Promise<void> }

/** Delivery counters for the admin System page (reset when the API restarts). */
const stats = { sent: 0, failed: 0, lastError: null as string | null, lastAt: null as string | null };
export const mailStatus = (configured: boolean) => ({ configured, ...stats });
export const _resetMailStatus = () => { stats.sent = 0; stats.failed = 0; stats.lastError = null; stats.lastAt = null; };

/** SMTP mailer from SMTP_* env vars. Returns null when not configured (password reset then logs a warning instead of sending). */
export function createMailer(env: NodeJS.ProcessEnv = process.env, transportOverride?: Transporter): Mailer | null {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) return null;
  const transport = transportOverride ?? nodemailer.createTransport({
    host: env.SMTP_HOST, port: Number(env.SMTP_PORT ?? 465), secure: env.SMTP_SECURE === "true",
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS }, connectionTimeout: 10_000, socketTimeout: 15_000,
  });
  const from = env.MAIL_FROM ?? `Deen Assistant <${env.SMTP_USER}>`;
  return {
    send: async (m) => {
      try { await transport.sendMail({ from, ...m }); stats.sent++; stats.lastAt = new Date().toISOString(); }
      catch (e) { stats.failed++; stats.lastError = (e as Error).message.replace(/\s+/g, " ").slice(0, 200); stats.lastAt = new Date().toISOString(); throw e; }
    },
  };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Password-reset email (English with a short Bengali line). The link is single-use and expires in one hour. */
export function resetEmail(name: string, url: string): Omit<MailMessage, "to"> {
  const n = name?.trim() || "there";
  const text = `Assalamu alaikum ${n},\n\nWe received a request to reset your Deen Assistant password. Open this link to choose a new one (valid for 1 hour):\n\n${url}\n\nIf you did not ask for this, you can ignore this email; your password will not change.\n\nপাসওয়ার্ড রিসেট করতে উপরের লিংকটি ব্যবহার করুন। আপনি অনুরোধ না করে থাকলে এই ইমেইল উপেক্ষা করুন।\n\nDeen Assistant`;
  const html = `<!doctype html><html><body style="margin:0;background:#f4f7f5;font-family:Arial,Helvetica,sans-serif;color:#1a2b22">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
<table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #dfe8e2">
<tr><td style="background:#16a34a;color:#fff;padding:18px 24px;font-size:20px;font-weight:bold">Deen Assistant</td></tr>
<tr><td style="padding:24px;line-height:1.6;font-size:15px">
<p style="margin:0 0 12px">Assalamu alaikum ${esc(n)},</p>
<p style="margin:0 0 18px">We received a request to reset your password. The link below is valid for 1 hour.</p>
<p style="margin:0 0 20px"><a href="${esc(url)}" style="display:inline-block;background:#16a34a;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:bold">Choose a new password</a></p>
<p style="margin:0 0 12px;font-size:13px;color:#566b5f">If the button does not work, copy this address into your browser:<br><span style="word-break:break-all">${esc(url)}</span></p>
<p style="margin:0 0 12px;font-size:13px;color:#566b5f">If you did not ask for this, ignore this email; your password will not change.</p>
<p style="margin:16px 0 0;font-size:13px;color:#566b5f">পাসওয়ার্ড রিসেট করতে উপরের বোতামে ক্লিক করুন। আপনি অনুরোধ না করে থাকলে এই ইমেইল উপেক্ষা করুন।</p>
</td></tr></table></td></tr></table></body></html>`;
  return { subject: "Reset your Deen Assistant password", text, html };
}
