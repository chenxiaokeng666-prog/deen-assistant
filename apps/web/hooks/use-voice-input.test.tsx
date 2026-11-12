import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { MAX_SECONDS, useVoiceInput, type VoiceError } from "./use-voice-input";

/** Fake microphone + recorder: stop() emits the recorded bytes (set via rec.bytes) the way a browser does. */
const rec = { bytes: 5000, last: null as any };
class FakeRecorder {
  static isTypeSupported = (m: string) => m === "audio/webm;codecs=opus" || m === "audio/webm";
  state: "inactive" | "recording" = "inactive"; mimeType: string; ondataavailable: any; onstop: any;
  constructor(public stream: MediaStream, opts?: { mimeType?: string }) { this.mimeType = opts?.mimeType ?? ""; rec.last = this; }
  start() { this.state = "recording"; }
  stop() { this.state = "inactive"; this.ondataavailable?.({ data: new Blob([new Uint8Array(rec.bytes)]) }); this.onstop?.(); }
}
const tracks = [{ stop: vi.fn() }, { stop: vi.fn() }];
const gum = vi.fn();
const fetchMock = vi.fn();

function setup(over: { lang?: string } = {}) {
  const onText = vi.fn(), onError = vi.fn<(e: VoiceError) => void>();
  const hook = renderHook(() => useVoiceInput({ lang: over.lang, onText, onError }));
  return { ...hook, onText, onError };
}
beforeEach(() => {
  vi.clearAllMocks(); rec.bytes = 5000;
  gum.mockResolvedValue({ getTracks: () => tracks });
  Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: gum }, configurable: true });
  vi.stubGlobal("MediaRecorder", FakeRecorder); vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ text: " What does the Quran say about patience? " }), { status: 200 }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("useVoiceInput", () => {
  it("records, uploads on stop with the clip type and a language hint, and returns the trimmed transcript", async () => {
    const { result, onText, onError } = setup({ lang: "bn" });
    await act(async () => { await result.current.start(); });
    expect(result.current.state).toBe("recording"); expect(rec.last.mimeType).toBe("audio/webm;codecs=opus"); // prefers opus webm when supported
    expect(fetchMock).not.toHaveBeenCalled(); // nothing is sent while recording
    await act(async () => { result.current.stop(); });
    await waitFor(() => expect(onText).toHaveBeenCalledWith("What does the Quran say about patience?"));
    const [url, init] = fetchMock.mock.calls[0]!; expect(url).toMatch(/\/v1\/transcribe\?lang=bn$/); expect(init.method).toBe("POST"); expect(init.credentials).toBe("include"); expect(init.headers["content-type"]).toBe("audio/webm");
    expect(result.current.state).toBe("idle"); expect(onError).not.toHaveBeenCalled(); expect(tracks.every((t) => t.stop.mock.calls.length > 0)).toBe(true); // microphone released
  });

  it("counts seconds while recording and stops by itself at the limit", async () => {
    vi.useFakeTimers(); const { result, onText } = setup();
    await act(async () => { await result.current.start(); });
    await act(async () => { vi.advanceTimersByTime(3000); }); expect(result.current.seconds).toBe(3);
    await act(async () => { vi.advanceTimersByTime((MAX_SECONDS - 3) * 1000); });
    await act(async () => { await vi.runAllTimersAsync(); });
    expect(result.current.state).toBe("idle"); expect(fetchMock).toHaveBeenCalledTimes(1); expect(onText).toHaveBeenCalled();
  });

  it("reports an unsupported browser and a blocked microphone", async () => {
    vi.stubGlobal("MediaRecorder", undefined); let h = setup(); await act(async () => { await h.result.current.start(); }); expect(h.onError).toHaveBeenCalledWith("unsupported");
    vi.stubGlobal("MediaRecorder", FakeRecorder); gum.mockRejectedValue(new DOMException("denied", "NotAllowedError")); h = setup();
    await act(async () => { await h.result.current.start(); }); expect(h.onError).toHaveBeenCalledWith("denied"); expect(h.result.current.state).toBe("idle");
  });

  it("cancel discards the recording: nothing is uploaded and the microphone is released", async () => {
    const { result, onText, onError } = setup();
    await act(async () => { await result.current.start(); }); await act(async () => { result.current.cancel(); });
    expect(result.current.state).toBe("idle"); expect(fetchMock).not.toHaveBeenCalled(); expect(onText).not.toHaveBeenCalled(); expect(onError).not.toHaveBeenCalled(); expect(tracks[0]!.stop).toHaveBeenCalled();
  });

  it("treats a tiny clip as silence without calling the server", async () => {
    rec.bytes = 100; const { result, onError } = setup();
    await act(async () => { await result.current.start(); }); await act(async () => { result.current.stop(); });
    await waitFor(() => expect(onError).toHaveBeenCalledWith("empty")); expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([[401, "signin"], [429, "limit"], [413, "toolong"], [502, "failed"], [500, "failed"]] as const)("maps HTTP %s to '%s'", async (status, err) => {
    fetchMock.mockResolvedValue(new Response("{}", { status })); const { result, onError, onText } = setup();
    await act(async () => { await result.current.start(); }); await act(async () => { result.current.stop(); });
    await waitFor(() => expect(onError).toHaveBeenCalledWith(err)); expect(onText).not.toHaveBeenCalled(); expect(result.current.state).toBe("idle");
  });

  it("reports an empty transcript and a network failure", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ text: "  " }), { status: 200 })); let h = setup();
    await act(async () => { await h.result.current.start(); }); await act(async () => { h.result.current.stop(); }); await waitFor(() => expect(h.onError).toHaveBeenCalledWith("empty"));
    fetchMock.mockRejectedValueOnce(new TypeError("network")); h = setup();
    await act(async () => { await h.result.current.start(); }); await act(async () => { h.result.current.stop(); }); await waitFor(() => expect(h.onError).toHaveBeenCalledWith("failed"));
  });

  it("ignores a second start while already recording", async () => {
    const { result } = setup(); await act(async () => { await result.current.start(); }); await act(async () => { await result.current.start(); });
    expect(gum).toHaveBeenCalledTimes(1);
  });
});
