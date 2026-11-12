import path from "node:path";
import sharp, { type OverlayOptions } from "sharp";

const API = process.env.INTERNAL_API_URL ?? "http://127.0.0.1:4000";
export const runtime = "nodejs";

const FONT = (f: string) => path.join(process.cwd(), "assets", "fonts", f);
const W = 1200, H = 630, PAD = 56, INNER = W - PAD * 2;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Text is shaped by Pango (inside sharp), which handles Bengali conjuncts and Arabic joining correctly. */
async function block(text: string, family: string, file: string, size: number, opts: { align?: "left" | "right"; color?: string; maxH?: number; ltr?: boolean } = {}) {
  let t = text, s = size;
  for (let i = 0; i < 6; i++) {
    const img = await sharp({ text: { text: `<span foreground="${opts.color ?? "#14352a"}">${opts.ltr ? "\u202A" : ""}${esc(t)}${opts.ltr ? "\u202C" : ""}</span>`, font: `${family} ${s}`, fontfile: FONT(file), width: INNER, wrap: "word", align: opts.align ?? "left", rgba: true, spacing: Math.round(s * 0.35) } }).png().toBuffer({ resolveWithObject: true });
    if (!opts.maxH || img.info.height <= opts.maxH) return { buf: img.data, h: img.info.height, w: img.info.width };
    if (i < 3) s = Math.max(20, Math.round(s * 0.88)); else t = `${t.slice(0, Math.max(40, Math.floor(t.length * 0.8) - 1))}…`;
  }
  const img = await sharp({ text: { text: esc(t.slice(0, 120)), font: `${family} 20`, fontfile: FONT(file), width: INNER, rgba: true } }).png().toBuffer({ resolveWithObject: true });
  return { buf: img.data, h: img.info.height, w: img.info.width };
}

/** Share card (1200x630 PNG): the verbatim passage with its reference. /card/verse?ref=quran:2:255&lang=bn */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const ref = u.searchParams.get("ref") ?? ""; const lang = u.searchParams.get("lang") === "bn" ? "bn" : "en";
  if (!/^(quran:\d{1,3}:\d{1,3}|hadith:[a-z]+:[\d.]+)$/.test(ref)) return new Response("bad ref", { status: 400 });
  const r = await fetch(`${API}/v1/passage?ref=${encodeURIComponent(ref)}&lang=${lang}`, { next: { revalidate: 86400 } }).catch(() => null);
  if (!r?.ok) return new Response("not found", { status: 404 });
  const p = (await r.json()) as { ref: string; arabic?: string; text: string };
  const parts = p.ref.split(":");
  const label = parts[0] === "quran" ? `Quran ${parts[1]}:${parts[2]}` : `${parts[1]![0]!.toUpperCase()}${parts[1]!.slice(1)} · ${parts[2]}`;
  try {
    const layers: OverlayOptions[] = []; let y = PAD;
    const bodyMax = H - PAD * 2 - 60;
    const hasAr = !!p.arabic;
    if (hasAr) {
      const a = await block(p.arabic!, "Amiri", "Amiri-Regular.ttf", 44, { align: "right", maxH: hasAr ? 190 : bodyMax });
      layers.push({ input: a.buf, left: PAD, top: y }); y += a.h + 26;
    }
    const bn = lang === "bn";
    const t = await block(p.text, bn ? "Noto Sans Bengali" : "Noto Sans", bn ? "NotoSansBengali-Medium.ttf" : "NotoSans-Medium.ttf", 32, { ltr: true, maxH: Math.max(120, H - PAD - 60 - y) });
    layers.push({ input: t.buf, left: PAD, top: y });
    const foot = await block(`${label}    ·    deenassistant.com`, "Noto Sans", "NotoSans-Medium.ttf", 26, { color: "#166534" });
    layers.push({ input: foot.buf, left: PAD, top: H - PAD - foot.h + 8 });
    const bg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0fdf4"/><stop offset="1" stop-color="#dcfce7"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/><rect x="0" y="0" width="12" height="${H}" fill="#16a34a"/></svg>`);
    const png = await sharp(bg).composite(layers).png({ compressionLevel: 9 }).toBuffer();
    return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400, s-maxage=86400" } });
  } catch (e) {
    console.error("card render failed", (e as Error).message);
    return new Response("render failed", { status: 500 });
  }
}
