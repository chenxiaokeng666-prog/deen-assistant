import { renderCard } from "@/lib/card";

const API = process.env.INTERNAL_API_URL ?? "http://127.0.0.1:4000";
export const runtime = "nodejs";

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
    const png = await renderCard({ label, arabic: p.arabic, text: p.text, lang });
    return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400, s-maxage=86400" } });
  } catch (e) {
    console.error("card render failed", (e as Error).message);
    return new Response("render failed", { status: 500 });
  }
}
