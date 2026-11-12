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

const FONT = "'Noto Sans Bengali','Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const C = { green: "#16a34a", dark: "#14532d", ink: "#1a2b22", mute: "#566b5f", bg: "#ffffff", card: "#ffffff", tint: "#f0fdf4", line: "#dcebe1" };

/** Full-width email shell: coloured header and footer bands run edge to edge, content fills the width (up to 720px on large screens). */
function shell(o: { title: string; preheader: string; body: string; footer: string }): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><style>@media only screen and (max-width:600px){.c{display:block!important;width:100%!important;padding:6px 0!important}}</style><title>${esc(o.title)}</title></head>
<body style="margin:0;padding:0;background:${C.bg};font-family:${FONT};color:${C.ink};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.bg}">${esc(o.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;background:${C.bg}">
<tr><td align="center" bgcolor="#0b4f38" style="background:#0b4f38;background-image:linear-gradient(160deg,#06352a 0%,#0b5c40 55%,#14774f 100%);padding:0;border-bottom:4px solid #e9c46a">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:720px;margin:0 auto"><tr><td align="center" style="padding:40px 28px 34px">
    <img src="https://deenassistant.com/icons/icon-192x192.png" width="84" height="84" alt="Deen Assistant" style="display:block;margin:0 auto 16px;width:84px;height:84px;border-radius:22px;border:3px solid rgba(255,255,255,.85)">
    <div style="font-size:30px;line-height:1.2;font-weight:700;color:#ffffff;letter-spacing:.4px">Deen <span style="color:#e9c46a">Assistant</span></div>
    <div style="margin-top:10px;font-size:13px;letter-spacing:2.4px;text-transform:uppercase;color:#b7e4cc">Cited Islamic answers</div>
    <div style="margin-top:18px;font-size:24px;line-height:1.4;color:#fff7df;font-family:'Amiri','Noto Naskh Arabic','Traditional Arabic','Geeza Pro',serif" dir="rtl">بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ</div>
  </td></tr></table>
</td></tr>
<tr><td style="padding:0">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:720px;margin:0 auto;background:${C.card}"><tr><td style="padding:36px 28px 32px;font-size:16px;line-height:1.75">${o.body}</td></tr></table>
</td></tr>
<tr><td style="background:${C.tint};border-top:1px solid ${C.line};padding:0">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:720px;margin:0 auto"><tr><td style="padding:22px 28px;font-size:13px;line-height:1.7;color:${C.mute}">${o.footer}</td></tr></table>
</td></tr>
</table></body></html>`;
}
const button = (href: string, label: string) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 6px"><tr><td style="border-radius:12px;background:${C.green}"><a href="${esc(href)}" style="display:inline-block;padding:15px 34px;font-size:17px;font-weight:700;color:#fff;text-decoration:none;border-radius:12px">${esc(label)}</a></td></tr></table>`;
const h1 = (t: string) => `<h1 style="margin:0 0 14px;font-size:28px;line-height:1.35;color:${C.dark};font-weight:700">${esc(t)}</h1>`;
const p = (t: string, extra = "") => `<p style="margin:0 0 16px;${extra}">${esc(t)}</p>`;
/** Two-column grid of feature cards that stacks on narrow screens. */
const grid = (items: { icon: string; title: string; text: string }[]) => {
  const cell = (i: { icon: string; title: string; text: string }) => `<td class="c" valign="top" width="50%" style="width:50%;padding:6px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;background:${C.tint};border:1px solid ${C.line};border-radius:14px"><tr><td style="padding:16px 18px;border-left:5px solid ${C.green};border-radius:14px 0 0 14px"><div style="margin:0 0 4px;font-size:16px;font-weight:700;color:${C.dark}">${esc(i.title)}</div><div style="font-size:14px;line-height:1.6;color:${C.mute}">${esc(i.text)}</div></td></tr></table></td>`;
  const rows: string[] = []; for (let i = 0; i < items.length; i += 2) rows.push(`<tr>${cell(items[i]!)}${items[i + 1] ? cell(items[i + 1]!) : "<td></td>"}</tr>`);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;margin:18px -6px 8px;table-layout:fixed">${rows.join("")}</table>`;
};
const quote = (label: string, text: string, ref: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 18px"><tr><td style="background:${C.tint};border-left:5px solid ${C.green};border-radius:10px;padding:16px 20px"><div style="font-size:12px;letter-spacing:1px;text-transform:uppercase;color:${C.mute};font-weight:700">${esc(label)} · ${esc(ref)}</div><div style="margin-top:8px;font-size:17px;line-height:1.75;color:${C.ink}">${esc(text)}</div></td></tr></table>`;

/** Password-reset email (English with a short Bengali line). The link is single-use and expires in one hour. */
export function resetEmail(name: string, url: string): Omit<MailMessage, "to"> {
  const n = name?.trim() || "there";
  const text = `Assalamu alaikum ${n},\n\nWe received a request to reset your Deen Assistant password. Open this link to choose a new one (valid for 1 hour):\n\n${url}\n\nIf you did not ask for this, you can ignore this email; your password will not change.\n\nপাসওয়ার্ড রিসেট করতে উপরের লিংকটি ব্যবহার করুন। আপনি অনুরোধ না করে থাকলে এই ইমেইল উপেক্ষা করুন।\n\nDeen Assistant`;
  const body = `${h1("Reset your password")}${p(`Assalamu alaikum ${n},`)}${p("We received a request to reset your Deen Assistant password. The button below works for one hour.")}${button(url, "Choose a new password")}
<p style="margin:18px 0 6px;font-size:13px;color:${C.mute}">If the button does not work, copy this address into your browser:<br><span style="word-break:break-all">${esc(url)}</span></p>
${p("If you did not ask for this, ignore this email. Your password will not change.", `font-size:14px;color:${C.mute}`)}
${p("পাসওয়ার্ড রিসেট করতে উপরের বোতামে ক্লিক করুন। আপনি অনুরোধ না করে থাকলে এই ইমেইল উপেক্ষা করুন।", `font-size:14px;color:${C.mute}`)}`;
  return { subject: "Reset your Deen Assistant password", text, html: shell({ title: "Reset your password", preheader: "Choose a new password. The link is valid for one hour.", body, footer: "Deen Assistant · Cited Islamic answers in Bengali, English and Arabic" }) };
}

/** One-time "we have moved" email to people who used the old site. Bengali for Bengali-profile users. */
export function winbackEmail(name: string, locale: string, appUrl = "https://deenassistant.com"): Omit<MailMessage, "to"> {
  const bn = locale === "bn"; const n = name?.trim() || (bn ? "ভাই/বোন" : "there");
  const subject = bn ? "দ্বীন অ্যাসিস্ট্যান্ট এখন নতুন রূপে" : "Deen Assistant has a new home";
  const T = bn
    ? { hi: `আসসালামু আলাইকুম ${n},`, h: "দ্বীন অ্যাসিস্ট্যান্ট এখন আরও সুন্দর ও দ্রুত", lead: "আমরা সম্পূর্ণ নতুন করে তৈরি করেছি। আপনার অ্যাকাউন্ট ও আগের সব প্রশ্ন-উত্তর যেমন ছিল তেমনই আছে।", what: "নতুন যা পাবেন", signin: "আগের মতোই Google বা ইমেইল দিয়ে সাইন ইন করুন। নতুন করে কিছু করতে হবে না।", cta: "দ্বীন অ্যাসিস্ট্যান্ট খুলুন", foot: "এটি একবারের বার্তা। আর পেতে না চাইলে এই ইমেইলের উত্তরে \"STOP\" লিখুন।", pre: "আপনার অ্যাকাউন্ট ও আগের সব আলাপ নিরাপদ আছে। নতুন সাইটে ঘুরে দেখুন।",
      f: [["📖", "সূত্রসহ উত্তর", "প্রতিটি উত্তরে কুরআন ও হাদিসের হুবহু আয়াত ও রেফারেন্স দেখানো হয়।"], ["🎧", "কুরআন তিলাওয়াত", "১৫০+ ক্বারীর তিলাওয়াত শুনুন, চ্যাটে বললেই চালু হয়ে যায়।"], ["🕌", "নামাজ ও ইফতারের সময়", "আপনার এলাকার সময়, কিবলা কম্পাস ও রিমাইন্ডারসহ।"], ["🧮", "যাকাত ক্যালকুলেটর", "সোনা-রুপার সরাসরি দামে আপনার মুদ্রায় হিসাব।"], ["🎙️", "ভয়েসে প্রশ্ন", "বাংলা, ইংরেজি বা আরবিতে বলুন, লেখা হয়ে যাবে।"], ["📅", "হিজরি তারিখ ও রমজান", "ক্যালেন্ডার, সেহরি ও ইফতারের পূর্ণ তালিকা।"]] }
    : { hi: `Assalamu alaikum ${n},`, h: "Deen Assistant is now faster and better", lead: "We have rebuilt it from the ground up. Your account and all your earlier conversations are exactly as you left them.", what: "What is new", signin: "Sign in the same way as before, with Google or your email. There is nothing you need to redo.", cta: "Open Deen Assistant", foot: "This is a one-time message. If you would rather not hear from us, reply with \"STOP\".", pre: "Your account and earlier conversations are safe. Come and take a look.",
      f: [["📖", "Answers with sources", "Every answer shows the exact Quran verses and Hadith it is based on."], ["🎧", "Quran recitation", "Listen to 150+ reciters; just ask in the chat and it plays."], ["🕌", "Prayer and iftar times", "For your place, with a Qibla compass and reminders."], ["🧮", "Zakat calculator", "Live gold and silver prices, in your own currency."], ["🎙️", "Ask by voice", "Speak in Bengali, English or Arabic and it is typed for you."], ["📅", "Hijri date and Ramadan", "Calendar plus a full sehri and iftar timetable."]] };
  const text = `${T.hi}\n\n${T.h}\n\n${T.lead}\n\n${T.what}:\n${T.f.map(([, t, d]) => `- ${t}: ${d}`).join("\n")}\n\n${T.signin}\n\n${appUrl}\n\n${T.foot}\n\nDeen Assistant`;
  const body = `${p(T.hi, "font-size:17px;color:" + C.mute)}${h1(T.h)}${p(T.lead, "font-size:17px")}${button(appUrl, T.cta)}
<h2 style="margin:30px 0 4px;font-size:20px;color:${C.dark}">${esc(T.what)}</h2>${grid(T.f.map(([icon, title, t]) => ({ icon: icon!, title: title!, text: t! })))}
${p(T.signin, "margin-top:18px")}${button(appUrl, T.cta)}`;
  return { subject, text, html: shell({ title: subject, preheader: T.pre, body, footer: `${esc(T.foot)}<br>Deen Assistant · deenassistant.com` }) };
}

/** Weekly digest: verbatim ayah and hadith from the corpus, plus a Hifz reminder. Every message carries a one-click unsubscribe link. */
export function digestEmail(o: { name: string; locale: "bn" | "ar" | "en"; ayah: { ref: string; text: string } | null; hadith: { ref: string; text: string } | null; due: number; unsubscribe: string; appUrl?: string }): Omit<MailMessage, "to"> {
  const app = o.appUrl ?? "https://deenassistant.com"; const bn = o.locale === "bn";
  const T = bn
    ? { subj: "এই সপ্তাহের আয়াত ও হাদিস", hi: `আসসালামু আলাইকুম ${o.name?.trim() || ""}`.trim(), h: "জুমার দিনের স্মরণ", ayah: "আয়াত", hadith: "হাদিস", due: (n: number) => `হিফজে ${n}টি আয়াত পুনরাবৃত্তির জন্য বাকি আছে।`, ask: "প্রশ্ন করুন", un: "সাপ্তাহিক ইমেইল বন্ধ করুন" }
    : { subj: "This week's ayah and hadith", hi: `Assalamu alaikum ${o.name?.trim() || ""}`.trim(), h: "A Friday reminder", ayah: "Ayah", hadith: "Hadith", due: (n: number) => `You have ${n} ayah${n === 1 ? "" : "s"} due for review in Hifz.`, ask: "Ask a question", un: "Stop the weekly email" };
  const blocks = [o.ayah && { h: T.ayah, ref: o.ayah.ref, t: o.ayah.text }, o.hadith && { h: T.hadith, ref: o.hadith.ref, t: o.hadith.text }].filter(Boolean) as { h: string; ref: string; t: string }[];
  const text = [T.hi, ...blocks.map((b) => `${b.h} (${b.ref})\n${b.t}`), o.due > 0 ? T.due(o.due) : "", `${T.ask}: ${app}`, `${T.un}: ${o.unsubscribe}`].filter(Boolean).join("\n\n");
  const body = `${p(T.hi, "font-size:17px;color:" + C.mute)}${h1(T.h)}${blocks.map((b) => quote(b.h, b.t, b.ref)).join("")}${o.due > 0 ? p(T.due(o.due), `padding:12px 16px;background:${C.tint};border-radius:10px`) : ""}${button(app, T.ask)}`;
  return { subject: T.subj, text, html: shell({ title: T.subj, preheader: blocks[0]?.t.slice(0, 90) ?? T.subj, body, footer: `<a href="${esc(o.unsubscribe)}" style="color:${C.mute}">${esc(T.un)}</a><br>Deen Assistant · deenassistant.com` }) };
}
