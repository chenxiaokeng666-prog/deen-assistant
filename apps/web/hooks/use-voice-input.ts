"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { API } from "@/lib/api";

export type VoiceState = "idle" | "recording" | "transcribing";
export type VoiceError = "unsupported" | "denied" | "empty" | "signin" | "limit" | "toolong" | "failed";
export const MAX_SECONDS = 60;

const MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
const pickMime = () => (typeof MediaRecorder === "undefined" ? undefined : MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported?.(m)));

/** Record from the microphone, send the clip for transcription, hand back the text. Nothing is sent until the user stops recording. */
export function useVoiceInput({ lang, onText, onError }: { lang?: string; onText: (text: string) => void; onError: (e: VoiceError) => void }) {
  const [state, setState] = useState<VoiceState>("idle");
  const [seconds, setSeconds] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const cancelled = useRef(false);
  const cb = useRef({ onText, onError, lang }); cb.current = { onText, onError, lang };
  const supported = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";

  const release = useCallback(() => { if (timer.current) clearInterval(timer.current); timer.current = null; stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; }, []);
  useEffect(() => () => { cancelled.current = true; try { if (rec.current?.state === "recording") rec.current.stop(); } catch {} release(); }, [release]);

  const send = useCallback(async (blob: Blob) => {
    if (blob.size < 800) { setState("idle"); cb.current.onError("empty"); return; }
    setState("transcribing");
    try {
      const q = cb.current.lang ? `?lang=${encodeURIComponent(cb.current.lang)}` : "";
      const r = await fetch(`${API}/v1/transcribe${q}`, { method: "POST", credentials: "include", headers: { "content-type": blob.type || "audio/webm" }, body: blob });
      if (r.status === 401) { cb.current.onError("signin"); return; }
      if (r.status === 429) { cb.current.onError("limit"); return; }
      if (r.status === 413) { cb.current.onError("toolong"); return; }
      if (!r.ok) { cb.current.onError("failed"); return; }
      const { text } = (await r.json()) as { text?: string };
      if (text?.trim()) cb.current.onText(text.trim()); else cb.current.onError("empty");
    } catch { cb.current.onError("failed"); } finally { setState("idle"); }
  }, []);

  const stop = useCallback(() => { if (rec.current?.state === "recording") { rec.current.stop(); } }, []);
  const cancel = useCallback(() => { cancelled.current = true; if (rec.current?.state === "recording") rec.current.stop(); else { release(); setState("idle"); } }, [release]);

  const start = useCallback(async () => {
    if (state !== "idle") return;
    if (!supported) { cb.current.onError("unsupported"); return; }
    let s: MediaStream;
    try { s = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { cb.current.onError("denied"); return; }
    stream.current = s; cancelled.current = false; chunks.current = [];
    const mime = pickMime();
    const r = mime ? new MediaRecorder(s, { mimeType: mime }) : new MediaRecorder(s);
    rec.current = r;
    r.ondataavailable = (e) => { if (e.data?.size) chunks.current.push(e.data); };
    r.onstop = () => {
      release();
      if (cancelled.current) { setState("idle"); setSeconds(0); return; }
      const blob = new Blob(chunks.current, { type: (r.mimeType || mime || "audio/webm").split(";")[0] });
      setSeconds(0); void send(blob);
    };
    r.start();
    setSeconds(0); setState("recording");
    timer.current = setInterval(() => setSeconds((n) => { if (n + 1 >= MAX_SECONDS) stop(); return n + 1; }), 1000);
  }, [state, supported, release, send, stop]);

  return { state, seconds, supported, start, stop, cancel };
}
