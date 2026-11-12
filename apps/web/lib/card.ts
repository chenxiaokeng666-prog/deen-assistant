import path from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import { LOGO_SVG_INNER } from "@/lib/logo-svg";

const FONT = (f: string) => path.join(process.cwd(), "assets", "fonts", f);
export const W = 1200, H = 630;
const GOLD = "#e9c46a", CREAM = "#fff7df", MIST = "#d7efe2";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

interface Block { buf: Buffer; w: number; h: number }
/** Text is shaped by Pango (inside sharp), which handles Bengali conjuncts and Arabic joining correctly. */
async function block(text: string, family: string, file: string, size: number, o: { width: number; align?: "left" | "centre" | "right"; color: string; maxH?: number; ltr?: boolean; weight?: string }): Promise<Block> {
  let t = text, s = size;
  const render = async (txt: string, sz: number) => {
    const img = await sharp({ text: { text: `<span foreground="${o.color}"${o.weight ? ` weight="${o.weight}"` : ""}>${o.ltr ? "‪" : ""}${esc(txt)}${o.ltr ? "‬" : ""}</span>`, font: `${family} ${sz}`, fontfile: FONT(file), width: o.width, wrap: "word", align: o.align ?? "left", rgba: true, spacing: Math.round(sz * 0.32) } }).png().toBuffer({ resolveWithObject: true });
    // A single unbreakable word can be wider than the box: shrink it to fit rather than failing the whole card
    if (img.info.width > o.width) { const r = await sharp(img.data).resize({ width: o.width }).png().toBuffer({ resolveWithObject: true }); return { buf: r.data, w: r.info.width, h: r.info.height }; }
    return { buf: img.data, w: img.info.width, h: img.info.height };
  };
  for (let i = 0; i < 7; i++) {
    const r = await render(t, s);
    if (!o.maxH || r.h <= o.maxH) return r;
    if (i < 3) s = Math.max(20, Math.round(s * 0.88)); else t = `${t.slice(0, Math.max(40, Math.floor(t.length * 0.82) - 1))}…`;
  }
  return render(t.slice(0, 120), 20);
}

/** Star pattern + frame + ornaments on a deep emerald background. */
function background(): Buffer {
  const star = (cx: number, cy: number, r: number) => { const p: string[] = []; for (let i = 0; i < 16; i++) { const a = (Math.PI / 8) * i - Math.PI / 2; const rr = i % 2 === 0 ? r : r * 0.45; p.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`); } return p.join(" "); };
  const corner = (x: number, y: number) => `<polygon points="${star(x, y, 11)}" fill="${GOLD}"/>`;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#06352a"/><stop offset=".55" stop-color="#0b5c40"/><stop offset="1" stop-color="#0a4a35"/></linearGradient>
  <radialGradient id="glow" cx=".5" cy=".42" r=".6"><stop offset="0" stop-color="#ffffff" stop-opacity=".14"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
  <pattern id="pt" width="84" height="84" patternUnits="userSpaceOnUse"><polygon points="${star(42, 42, 30)}" fill="none" stroke="#ffffff" stroke-opacity=".07" stroke-width="1.2"/><circle cx="42" cy="42" r="3" fill="none" stroke="#ffffff" stroke-opacity=".07"/></pattern>
  <linearGradient id="line" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${GOLD}" stop-opacity="0"/><stop offset=".5" stop-color="${GOLD}"/><stop offset="1" stop-color="${GOLD}" stop-opacity="0"/></linearGradient>
</defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/><rect width="${W}" height="${H}" fill="url(#pt)"/><rect width="${W}" height="${H}" fill="url(#glow)"/>
<rect x="26" y="26" width="${W - 52}" height="${H - 52}" rx="22" fill="none" stroke="${GOLD}" stroke-opacity=".75" stroke-width="2"/>
<rect x="38" y="38" width="${W - 76}" height="${H - 76}" rx="16" fill="none" stroke="${GOLD}" stroke-opacity=".28" stroke-width="1"/>
${corner(26, 26)}${corner(W - 26, 26)}${corner(26, H - 26)}${corner(W - 26, H - 26)}
<rect x="${W / 2 - 220}" y="${H - 84}" width="440" height="1.5" fill="url(#line)"/>
</svg>`);
}
const logo = (size: number) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="${size}" height="${size}">${LOGO_SVG_INNER}</svg>`);
const divider = () => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="260" height="22"><rect x="0" y="10" width="100" height="1.5" fill="${GOLD}" opacity=".6"/><rect x="160" y="10" width="100" height="1.5" fill="${GOLD}" opacity=".6"/><polygon points="${(() => { const p: string[] = []; for (let i = 0; i < 16; i++) { const a = (Math.PI / 8) * i - Math.PI / 2; const rr = i % 2 === 0 ? 10 : 4.5; p.push(`${(130 + rr * Math.cos(a)).toFixed(1)},${(11 + rr * Math.sin(a)).toFixed(1)}`); } return p.join(" "); })()}" fill="${GOLD}"/></svg>`);

export interface CardInput { label: string; arabic?: string; text: string; lang: "bn" | "en" }

/** 1200x630 share card: emerald background, gold frame, Arabic text in cream, translation in white. */
export async function renderCard(c: CardInput): Promise<Buffer> {
  const layers: OverlayOptions[] = [];
  const PADX = 96, innerW = W - PADX * 2;
  // header: logo + brand on the left, reference pill on the right
  layers.push({ input: logo(54), left: 70, top: 58 });
  const brand = await block("Deen Assistant", "Noto Sans", "NotoSans-Medium.ttf", 28, { width: 360, color: "#ffffff" });
  layers.push({ input: brand.buf, left: 136, top: 58 + Math.round((54 - brand.h) / 2) });
  const ref = await block(c.label, "Noto Sans", "NotoSans-Medium.ttf", 24, { width: 420, color: "#06352a", align: "centre" });
  const pw = Math.min(ref.w, 420) + 44, ph = ref.h + 14;
  const pill = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${pw}" height="${ph}"><rect width="${pw}" height="${ph}" rx="${ph / 2}" fill="${GOLD}"/></svg>`);
  layers.push({ input: pill, left: W - 70 - pw, top: 63 }); layers.push({ input: ref.buf, left: W - 70 - pw + Math.round((pw - ref.w) / 2), top: 63 + 7 });

  // body, vertically centred between header and footer
  const top = 150, bottom = H - 104, avail = bottom - top;
  const bn = c.lang === "bn";
  const ar = c.arabic ? await block(c.arabic, "Amiri", "Amiri-Regular.ttf", 46, { width: innerW, align: "centre", color: CREAM, maxH: Math.min(190, Math.round(avail * 0.5)) }) : null;
  const gap = ar ? 40 : 0;
  const tr = await block(c.text, bn ? "Noto Sans Bengali" : "Noto Sans", bn ? "NotoSansBengali-Medium.ttf" : "NotoSans-Medium.ttf", ar ? 30 : 38, { width: innerW, align: "centre", color: ar ? MIST : "#ffffff", ltr: true, maxH: avail - (ar?.h ?? 0) - gap });
  const total = (ar?.h ?? 0) + gap + tr.h;
  let y = top + Math.max(0, Math.round((avail - total) / 2));
  if (ar) { layers.push({ input: ar.buf, left: Math.round((W - ar.w) / 2), top: y }); y += ar.h; layers.push({ input: divider(), left: Math.round((W - 260) / 2), top: y + 9 }); y += gap; }
  layers.push({ input: tr.buf, left: Math.round((W - tr.w) / 2), top: y });

  const foot = await block("deenassistant.com", "Noto Sans", "NotoSans-Medium.ttf", 24, { width: 400, align: "centre", color: GOLD });
  layers.push({ input: foot.buf, left: Math.round((W - foot.w) / 2), top: H - 70 });
  return sharp(background()).composite(layers).png({ compressionLevel: 9 }).toBuffer();
}
