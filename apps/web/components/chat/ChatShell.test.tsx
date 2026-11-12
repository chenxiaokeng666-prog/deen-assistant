import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { StreamHandlers } from "@/lib/api";
import { media } from "../../test/setup";

const h = vi.hoisted(() => ({
  session: { data: { user: { name: "Test User", image: null } } as any, isPending: false },
  push: vi.fn(), api: vi.fn(), streamChat: vi.fn(),
  toast: { error: vi.fn(), success: vi.fn(), message: vi.fn() },
}));
vi.mock("@/lib/auth-client", () => ({ authClient: { useSession: () => h.session } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: h.push }) }));
vi.mock("next/link", () => ({ default: ({ children, href }: any) => <a href={href}>{children}</a> }));
vi.mock("sonner", () => ({ toast: h.toast }));
vi.mock("@/lib/api", () => ({ api: h.api, streamChat: h.streamChat, API: "" }));
vi.mock("@/lib/i18n", () => ({ useI18n: () => ({ locale: "en", setLocale: vi.fn(), t: (k: string) => k }) }));

import ChatShell from "./ChatShell";

const src = (n: number) => ({ ref: `quran:2:${n}`, text: `Translation ${n}`, arabic: `عربي ${n}` });
/** A stream we control from the test: call .emit(...) to push events, .finish() to end it. */
function controllableStream() {
  let handlers!: StreamHandlers; let resolve!: () => void; let reject!: (e: unknown) => void; let body: any;
  h.streamChat.mockImplementationOnce((b: any, hd: StreamHandlers, signal?: AbortSignal) => {
    handlers = hd; body = b;
    signal?.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
    return new Promise<void>((res, rej) => { resolve = res; reject = rej; });
  });
  return { get body() { return body; }, emit: (fn: (hd: StreamHandlers) => void) => act(() => fn(handlers)), finish: () => act(async () => resolve()), fail: (e: unknown) => act(async () => reject(e)) };
}

const CHATS = [{ id: "c-old", title: "Old question about zakat", createdAt: new Date().toISOString() }];
beforeEach(() => {
  vi.clearAllMocks(); try { localStorage.clear(); } catch {} h.session.data = { user: { name: "Test User", image: null } }; window.history.replaceState(null, "", "/");
  h.api.mockImplementation(async (path: string) => {
    if (path === "/v1/chats") return CHATS;
    if (path.startsWith("/v1/chats/c-old")) return { chat: CHATS[0], messages: [
      { id: 1, role: "user", content: "What is zakat?", citations: [], rating: 0 },
      { id: 2, role: "assistant", content: "Zakat is an obligation [quran:2:43].", citations: ["quran:2:43"], followups: ["Who pays zakat?"], rating: -1, sources: [{ ref: "quran:2:43", text: "Establish prayer and give zakat", arabic: "وَأَقِيمُوا" }] },
    ] };
    if (path === "/v1/hijri") return { month: 6, day: 2 };
    if (path.startsWith("/v1/daily-ayah")) return { ref: "quran:94:5", text: "With hardship comes ease", arabic: "فَإِنَّ" };
    if (path.includes("/feedback")) return { ok: true };
    return {};
  });
});

const ask = async (q: string) => { await userEvent.type(screen.getByLabelText("Your question"), q); await userEvent.keyboard("{Enter}"); };

describe("ChatShell", () => {
  it("streams an answer: status, live text, then the verified answer with sources, follow-ups and a saved id", async () => {
    render(<ChatShell />);
    const s = controllableStream();
    await ask("What does the Quran say about patience?");
    expect(s.body).toMatchObject({ message: "What does the Quran say about patience?", locale: "auto" });
    expect(screen.getByText("What does the Quran say about patience?")).toBeInTheDocument();
    expect(screen.getByLabelText("Your question")).toHaveValue("");

    await s.emit((hd) => { hd.onMeta?.({ chatId: "c-new" }); hd.onStatus?.("retrieve"); });
    expect(await screen.findByText(/Searching the Quran and Hadith/)).toBeInTheDocument();
    expect(window.location.search).toBe("?c=c-new"); // conversation is deep-linkable
    // the sidebar lists the new conversation immediately (before the server list is re-fetched)
    expect(within(screen.getByLabelText("Chat history")).getByRole("button", { name: "What does the Quran say about patience?" })).toBeInTheDocument();

    await s.emit((hd) => { hd.onDelta?.("Patience is "); hd.onDelta?.("rewarded [quran:2:153]"); });
    expect(await screen.findByText(/Patience is rewarded/)).toBeInTheDocument();
    expect(screen.queryByText(/Searching the Quran/)).not.toBeInTheDocument(); // status gives way to live text
    expect(screen.queryByRole("region", { name: "Sources" })).not.toBeInTheDocument(); // sources only after verification
    expect(screen.getByRole("button", { name: "Stop generating" })).toBeInTheDocument();

    await s.emit((hd) => hd.onDone?.({ messageId: 42, answer: "Patience is rewarded [quran:2:153].", followups: ["What is sabr?"], citations: [src(153)] }));
    await s.finish();
    await userEvent.click(await screen.findByRole("button", { name: /Sources \(1\) · verified/ })); // collapsed until opened
    expect(within(screen.getByRole("region", { name: "Sources" })).getByText("Translation 153")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "What is sabr?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument(); // composer is back to idle
    expect(h.api).toHaveBeenCalledWith("/v1/chats"); // list re-fetched once the answer is saved
  });

  it("a follow-up reuses the same conversation, and regenerate re-asks without sending a new question", async () => {
    render(<ChatShell />);
    const s1 = controllableStream();
    await ask("First question");
    await s1.emit((hd) => { hd.onMeta?.({ chatId: "c1" }); hd.onDone?.({ messageId: 1, answer: "Answer one.", followups: ["Tell me more?"], citations: [] }); });
    await s1.finish();

    const s2 = controllableStream();
    await userEvent.click(await screen.findByRole("button", { name: "Tell me more?" }));
    expect(s2.body).toMatchObject({ message: "Tell me more?", chatId: "c1" });
    await s2.emit((hd) => hd.onDone?.({ messageId: 2, answer: "Answer two.", followups: [], citations: [] }));
    await s2.finish();

    const s3 = controllableStream();
    await userEvent.click(await screen.findByRole("button", { name: "Regenerate" }));
    expect(s3.body).toEqual({ regenerate: true, chatId: "c1", locale: "auto" }); // no message: the server re-asks the last one
    expect(screen.queryByText("Answer two.")).not.toBeInTheDocument(); // the old answer is replaced
    await s3.emit((hd) => hd.onDone?.({ messageId: 3, answer: "Answer two, again.", followups: [], citations: [] }));
    await s3.finish();
    expect(await screen.findByText("Answer two, again.")).toBeInTheDocument();
    expect(screen.getAllByText("Tell me more?").length).toBe(1); // the question is not duplicated
  });

  it("Stop aborts the request and removes the partial answer", async () => {
    render(<ChatShell />);
    const s = controllableStream();
    await ask("A long question");
    await s.emit((hd) => { hd.onMeta?.({ chatId: "c9" }); hd.onDelta?.("Partial text"); });
    expect(await screen.findByText("Partial text")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Stop generating" }));
    await waitFor(() => expect(screen.queryByText("Partial text")).not.toBeInTheDocument());
    expect(h.toast.message).toHaveBeenCalledWith("Stopped");
    expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();
  });

  it("explains rate limits and generic failures with a toast and drops the placeholder", async () => {
    render(<ChatShell />);
    const s = controllableStream();
    await ask("question");
    await s.fail(Object.assign(new Error("rate_limited"), { status: 429 }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith(expect.stringMatching(/limit reached/i)));
    const s2 = controllableStream();
    await ask("another");
    await s2.fail(Object.assign(new Error("assistant_unavailable"), { status: 502 }));
    await waitFor(() => expect(h.toast.error).toHaveBeenLastCalledWith(expect.stringMatching(/Something went wrong/)));
  });

  it("opens a past conversation from the sidebar with its verified sources and saved feedback", async () => {
    render(<ChatShell />);
    await userEvent.click(await screen.findByRole("button", { name: "Old question about zakat" }));
    expect(await screen.findByText(/Zakat is an obligation/)).toBeInTheDocument();
    expect(h.api).toHaveBeenCalledWith("/v1/chats/c-old?lang=en");
    expect(screen.queryByText("Establish prayer and give zakat")).not.toBeInTheDocument(); // collapsed by default
    await userEvent.click(await screen.findByRole("button", { name: /Sources \(1\) · verified/ }));
    expect(within(screen.getByRole("region", { name: "Sources" })).getByText("Establish prayer and give zakat")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Not helpful" })).toHaveAttribute("aria-pressed", "true"); // earlier thumbs-down is remembered
    expect(screen.getByRole("button", { name: "Who pays zakat?" })).toBeInTheDocument(); // last answer keeps its follow-ups
  });

  describe("voice questions", () => {
    class Rec { static isTypeSupported = () => true; state = "inactive"; mimeType = "audio/webm"; ondataavailable: any; onstop: any; constructor(public s: any) {} start() { this.state = "recording"; } stop() { this.state = "inactive"; this.ondataavailable?.({ data: new Blob([new Uint8Array(4000)]) }); this.onstop?.(); } }
    const setupMic = (text: string) => {
      Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: vi.fn() }] })) }, configurable: true });
      vi.stubGlobal("MediaRecorder", Rec);
      const f = vi.fn(async () => new Response(JSON.stringify({ text }), { status: 200 })); vi.stubGlobal("fetch", f); return f;
    };
    it("puts the transcript in the question box for review and does NOT send it", async () => {
      const f = setupMic("What breaks the fast?"); render(<ChatShell />);
      await userEvent.click(screen.getByRole("button", { name: "Start voice question" }));
      expect(await screen.findByRole("status")).toHaveTextContent("Listening");
      await userEvent.click(screen.getByRole("button", { name: "Stop recording and transcribe" }));
      await waitFor(() => expect(screen.getByLabelText("Your question")).toHaveValue("What breaks the fast?"));
      expect(f).toHaveBeenCalledWith(expect.stringContaining("/v1/transcribe?lang=en"), expect.anything());
      expect(h.streamChat).not.toHaveBeenCalled(); // the user decides when to send
      await userEvent.click(screen.getByRole("button", { name: "Start voice question" })); await userEvent.click(await screen.findByRole("button", { name: "Stop recording and transcribe" }));
      await waitFor(() => expect(screen.getByLabelText("Your question")).toHaveValue("What breaks the fast? What breaks the fast?")); // a second clip is appended
      vi.unstubAllGlobals();
    });
    it("explains an unsupported browser", async () => {
      Object.defineProperty(navigator, "mediaDevices", { value: undefined, configurable: true }); render(<ChatShell />);
      await userEvent.click(screen.getByRole("button", { name: "Start voice question" }));
      await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith("Voice input is not supported in this browser."));
    });
  });

  it("plays a requested recitation inside the streamed answer", async () => {
    render(<ChatShell />);
    const s = controllableStream();
    await ask("Play Surah Al-Fatihah");
    await s.emit((hd) => { hd.onMeta?.({ chatId: "c-audio" }); hd.onStatus?.("play_quran_audio"); });
    expect(await screen.findByText(/Preparing the recitation/)).toBeInTheDocument();
    await s.emit((hd) => hd.onDone?.({ messageId: 9, answer: "Playing Surah Al-Fatihah.", followups: [], citations: [],
      audio: [{ kind: "surah", surah: 1, title: "Surah Al-Fatihah", reciter: "Mishary Rashid Alafasy", url: "https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/1.mp3" }] }));
    await s.finish();
    expect(await screen.findByRole("group", { name: "Audio: Surah Al-Fatihah" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(media.played).toContain("https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/1.mp3");
  });

  it("restores recitations when an old conversation is opened", async () => {
    h.api.mockImplementation(async (path: string) => {
      if (path === "/v1/chats") return CHATS;
      if (path.startsWith("/v1/chats/c-old")) return { chat: CHATS[0], messages: [{ id: 1, role: "user", content: "Play Yasin" }, { id: 2, role: "assistant", content: "Playing Surah Ya-Sin.", sources: [], rating: 0, audio: [{ kind: "surah", surah: 36, title: "Surah Ya-Sin", reciter: "Alafasy", url: "https://cdn/36.mp3" }] }] };
      return {};
    });
    render(<ChatShell />);
    await userEvent.click(await screen.findByRole("button", { name: "Old question about zakat" }));
    expect(await screen.findByRole("group", { name: "Audio: Surah Ya-Sin" })).toBeInTheDocument();
  });

  it("saves feedback through the API and rolls it back if saving fails", async () => {
    render(<ChatShell />);
    await userEvent.click(await screen.findByRole("button", { name: "Old question about zakat" }));
    await screen.findByText(/Zakat is an obligation/);
    await userEvent.click(screen.getByRole("button", { name: "Helpful" }));
    await waitFor(() => expect(h.api).toHaveBeenCalledWith("/v1/messages/2/feedback", { method: "PUT", json: { rating: 1, reason: undefined } }));
    expect(screen.getByRole("button", { name: "Helpful" })).toHaveAttribute("aria-pressed", "true");

    h.api.mockImplementationOnce(async () => { throw new Error("boom"); });
    await userEvent.click(screen.getByRole("button", { name: "Helpful" })); // toggle off -> fails
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith("Could not save your feedback"));
    expect(screen.getByRole("button", { name: "Helpful" })).toHaveAttribute("aria-pressed", "true"); // rolled back
  });

  it("deletes a conversation after confirmation", async () => {
    render(<ChatShell />);
    await userEvent.click(await screen.findByRole("button", { name: "Delete chat Old question about zakat" }));
    await userEvent.click(await screen.findByRole("button", { name: "Delete" }));
    await waitFor(() => expect(h.api).toHaveBeenCalledWith("/v1/chats/c-old", { method: "DELETE" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Old question about zakat" })).not.toBeInTheDocument());
  });

  it("sends the chosen answer language", async () => {
    render(<ChatShell />);
    await userEvent.click(screen.getByRole("button", { name: /Answer language/ }));
    await userEvent.click(await screen.findByText("বাংলা"));
    const s = controllableStream();
    await ask("hello");
    expect(s.body).toMatchObject({ locale: "bn" });
    await s.finish();
  });

  it("lets a signed-out visitor try a question through the free-trial route, without saving anything", async () => {
    h.session.data = null;
    render(<ChatShell />);
    expect(screen.getByRole("link", { name: "Sign in" })).toBeInTheDocument(); // sidebar invitation
    const s = controllableStream();
    await ask("Can I ask without an account?");
    expect(h.streamChat).toHaveBeenCalledTimes(1);
    expect(h.streamChat.mock.calls[0]![3]).toBe("/v1/try/chat/stream");
    expect(s.body).toEqual({ message: "Can I ask without an account?", locale: "auto", history: [] });
    expect(h.push).not.toHaveBeenCalled();
    await s.emit((hd) => hd.onMeta?.({ chatId: "trial" }));
    await s.emit((hd) => hd.onDone?.({ answer: "Yes.", citations: [], followups: [] }));
    await s.finish();
    expect(await screen.findByText("Yes.")).toBeInTheDocument();
    expect(screen.getByText(/free trial answer/i)).toBeInTheDocument(); // soft prompt to sign in
    expect(window.location.search).toBe(""); // no /?c=<id> deep link for a conversation that is not stored
    expect(h.api).not.toHaveBeenCalledWith("/v1/chats");
  });

  it("sends earlier turns as history for a visitor's follow-up question", async () => {
    h.session.data = null;
    render(<ChatShell />);
    const s1 = controllableStream();
    await ask("First question");
    await s1.emit((hd) => hd.onDone?.({ answer: "First answer", citations: [], followups: [] }));
    await s1.finish();
    const s2 = controllableStream();
    await ask("Second question");
    expect(s2.body.history).toEqual([{ role: "user", content: "First question" }, { role: "assistant", content: "First answer" }]);
    await s2.finish();
  });

  it("asks a visitor who used up the free questions to sign in, and keeps their question", async () => {
    h.session.data = null;
    render(<ChatShell />);
    const s = controllableStream();
    await ask("One more please");
    await s.fail(Object.assign(new Error("trial_used"), { status: 429, code: "trial_used" }));
    expect(await screen.findByText(/used your free questions/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create free account" })).toHaveAttribute("href", "/auth/register");
    expect(screen.queryByText("Daily question limit reached. Please try again tomorrow.")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Your question")).toHaveValue("One more please");
  });

  it("explains when the site-wide free trial is exhausted", async () => {
    h.session.data = null;
    render(<ChatShell />);
    const s = controllableStream();
    await ask("Hello");
    await s.fail(Object.assign(new Error("x"), { status: 429, code: "trial_unavailable" }));
    expect(await screen.findByText(/Free questions are unavailable right now/i)).toBeInTheDocument();
  });

  it("shows occasion-aware starters and the ayah of the day on the empty screen", async () => {
    render(<ChatShell />);
    expect(await screen.findByText("Ayah of the day")).toBeInTheDocument();
    expect(await screen.findByText("With hardship comes ease")).toBeInTheDocument();
    const s = controllableStream();
    await userEvent.click(screen.getByRole("button", { name: /Patience/ })); // a starter card sends immediately
    expect(s.body).toMatchObject({ message: "What does the Quran say about patience?" });
    await s.finish();
  });
});
