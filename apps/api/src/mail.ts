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

/** One-time "we have moved" email to people who used the old site. Bengali for Bengali-profile users. */
export function winbackEmail(name: string, locale: string, appUrl = "https://deenassistant.com"): Omit<MailMessage, "to"> {
  const bn = locale === "bn"; const n = name?.trim() || (bn ? "ভাই/বোন" : "there");
  const subject = bn ? "দ্বীন অ্যাসিস্ট্যান্ট এখন নতুন রূপে" : "Deen Assistant has a new home";
  const lines = bn
    ? [`আসসালামু আলাইকুম ${n},`, "দ্বীন অ্যাসিস্ট্যান্ট নতুন করে তৈরি হয়েছে। আপনার অ্যাকাউন্ট ও আগের সব প্রশ্ন-উত্তর যেমন ছিল তেমনই আছে।", "নতুন যা আছে: কুরআন ও হাদিসের সূত্রসহ দ্রুত উত্তর, কুরআন তিলাওয়াত (১৫০+ ক্বারী), নামাজ ও ইফতারের সময়, যাকাত ক্যালকুলেটর, হিজরি তারিখ, এবং ভয়েসে প্রশ্ন করার সুবিধা।", "আগের মতোই Google বা ইমেইল দিয়ে সাইন ইন করুন।"]
    : [`Assalamu alaikum ${n},`, "Deen Assistant has been rebuilt. Your account and your earlier conversations are exactly as you left them.", "What is new: faster answers with Quran and Hadith sources, Quran recitation by 150+ reciters, prayer and iftar times, a zakat calculator, Hijri dates, and asking questions by voice.", "Sign in the same way as before, with Google or your email."];
  const cta = bn ? "খুলুন" : "Open Deen Assistant";
  const foot = bn ? "এটি একবারের বার্তা। আর পেতে না চাইলে এই ইমেইলের উত্তরে \"STOP\" লিখুন।" : "This is a one-time message. If you would rather not hear from us, reply with \"STOP\".";
  const text = `${lines.join("\n\n")}\n\n${appUrl}\n\n${foot}\n\nDeen Assistant`;
  const html = `<!doctype html><html><body style="margin:0;background:#f4f7f5;font-family:Arial,Helvetica,sans-serif;color:#1a2b22"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px"><table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #dfe8e2"><tr><td style="background:#16a34a;color:#fff;padding:18px 24px;font-size:20px;font-weight:bold">Deen Assistant</td></tr><tr><td style="padding:24px;line-height:1.7;font-size:15px">${lines.map((l) => `<p style="margin:0 0 14px">${esc(l)}</p>`).join("")}<p style="margin:20px 0"><a href="${esc(appUrl)}" style="display:inline-block;background:#16a34a;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:bold">${cta}</a></p><p style="margin:0;font-size:12px;color:#566b5f">${esc(foot)}</p></td></tr></table></td></tr></table></body></html>`;
  return { subject, text, html };
}

/** Weekly digest: verbatim ayah and hadith from the corpus, plus a Hifz reminder. Every message carries a one-click unsubscribe link. */
export function digestEmail(o: { name: string; locale: "bn" | "ar" | "en"; ayah: { ref: string; text: string } | null; hadith: { ref: string; text: string } | null; due: number; unsubscribe: string; appUrl?: string }): Omit<MailMessage, "to"> {
  const app = o.appUrl ?? "https://deenassistant.com"; const bn = o.locale === "bn";
  const T = bn
    ? { subj: "এই সপ্তাহের আয়াত ও হাদিস", hi: `আসসালামু আলাইকুম ${o.name?.trim() || ""}`.trim(), ayah: "আয়াত", hadith: "হাদিস", due: (n: number) => `হিফজে ${n}টি আয়াত পুনরাবৃত্তির জন্য বাকি আছে।`, ask: "প্রশ্ন করুন", un: "সাপ্তাহিক ইমেইল বন্ধ করুন" }
    : { subj: "This week's ayah and hadith", hi: `Assalamu alaikum ${o.name?.trim() || ""}`.trim(), ayah: "Ayah", hadith: "Hadith", due: (n: number) => `You have ${n} ayah${n === 1 ? "" : "s"} due for review in Hifz.`, ask: "Ask a question", un: "Stop the weekly email" };
  const blocks = [o.ayah && { h: T.ayah, ref: o.ayah.ref, t: o.ayah.text }, o.hadith && { h: T.hadith, ref: o.hadith.ref, t: o.hadith.text }].filter(Boolean) as { h: string; ref: string; t: string }[];
  const text = [T.hi, ...blocks.map((b) => `${b.h} (${b.ref})\n${b.t}`), o.due > 0 ? T.due(o.due) : "", `${T.ask}: ${app}`, `${T.un}: ${o.unsubscribe}`].filter(Boolean).join("\n\n");
  const html = `<!doctype html><html><body style="margin:0;background:#f4f7f5;font-family:Arial,Helvetica,sans-serif;color:#1a2b22"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px"><table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #dfe8e2"><tr><td style="background:#16a34a;color:#fff;padding:18px 24px;font-size:20px;font-weight:bold">Deen Assistant</td></tr><tr><td style="padding:24px;line-height:1.7;font-size:15px"><p style="margin:0 0 14px">${esc(T.hi)}</p>${blocks.map((b) => `<p style="margin:0 0 4px;font-size:12px;color:#566b5f;text-transform:uppercase">${esc(b.h)} · ${esc(b.ref)}</p><p style="margin:0 0 16px">${esc(b.t)}</p>`).join("")}${o.due > 0 ? `<p style="margin:0 0 16px">${esc(T.due(o.due))}</p>` : ""}<p style="margin:20px 0"><a href="${esc(app)}" style="display:inline-block;background:#16a34a;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:bold">${esc(T.ask)}</a></p><p style="margin:0;font-size:12px"><a href="${esc(o.unsubscribe)}" style="color:#566b5f">${esc(T.un)}</a></p></td></tr></table></td></tr></table></body></html>`;
  return { subject: T.subj, text, html };
}
