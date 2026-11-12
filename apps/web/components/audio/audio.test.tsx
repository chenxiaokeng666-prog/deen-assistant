import { beforeEach, describe, expect, it, vi } from "vitest";
import { media } from "../../test/setup";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

const h = vi.hoisted(() => ({ api: vi.fn(), toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/lib/api", () => ({ api: h.api, streamChat: vi.fn() }));
vi.mock("sonner", () => ({ toast: h.toast }));
vi.mock("@/lib/auth-client", () => ({ authClient: { useSession: () => ({ data: null, isPending: false }) } }));

import { AudioPlayer, formatTime } from "./AudioPlayer";
import { ReciterSelect } from "./ReciterSelect";
import { PlayAyahButton } from "./PlayAyahButton";
import { useAyahPlayback } from "@/hooks/use-ayah-playback";
import { useReciter } from "@/hooks/use-reciter";
import { announcePlaying } from "@/lib/audio-bus";

const play = HTMLMediaElement.prototype.play as unknown as ReturnType<typeof vi.fn>;
const pause = HTMLMediaElement.prototype.pause as unknown as ReturnType<typeof vi.fn>;
const SRC = "https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/1.mp3";
beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });

describe("formatTime", () => { it("formats seconds and unknown durations", () => { expect(formatTime(0)).toBe("0:00"); expect(formatTime(75)).toBe("1:15"); expect(formatTime(3599)).toBe("59:59"); expect(formatTime(NaN)).toBe("–:––"); expect(formatTime(Infinity)).toBe("–:––"); }); });

describe("AudioPlayer", () => {
  it("shows title and reciter, plays and pauses, and exposes accessible controls", async () => {
    render(<AudioPlayer src={SRC} title="Surah Al-Fatihah" subtitle="Mishary Rashid Alafasy" />);
    expect(screen.getByRole("group", { name: "Audio: Surah Al-Fatihah" })).toBeInTheDocument(); expect(screen.getByText("Mishary Rashid Alafasy")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open audio file" })).toHaveAttribute("href", SRC);
    await userEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(play).toHaveBeenCalledTimes(1); expect(media.played).toContain(SRC);
    expect(await screen.findByRole("button", { name: "Pause" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Pause" })); expect(pause).toHaveBeenCalled();
    expect(await screen.findByRole("button", { name: "Play" })).toBeInTheDocument();
  });

  it("cycles playback speed", async () => {
    render(<AudioPlayer src={SRC} title="t" />);
    const rate = screen.getByRole("button", { name: /Playback speed/ }); expect(rate).toHaveTextContent("1×");
    await userEvent.click(rate); expect(rate).toHaveTextContent("1.25×"); await userEvent.click(rate); expect(rate).toHaveTextContent("1.5×");
    await userEvent.click(rate); expect(rate).toHaveTextContent("0.75×"); await userEvent.click(rate); expect(rate).toHaveTextContent("1×");
  });

  it("seeks once the duration is known, and shows time", async () => {
    const { container } = render(<AudioPlayer src={SRC} title="t" />);
    const a = container.querySelector("audio")!; expect(screen.getByLabelText("Seek")).toBeDisabled();
    Object.defineProperty(a, "duration", { value: 120, configurable: true }); fireEvent.loadedMetadata(a);
    expect(screen.getByText("2:00")).toBeInTheDocument(); const seek = screen.getByLabelText("Seek"); expect(seek).toBeEnabled();
    fireEvent.change(seek, { target: { value: "30" } }); expect(a.currentTime).toBe(30); expect(screen.getByText("0:30")).toBeInTheDocument();
  });

  it("reports load errors and lets the user retry", async () => {
    const { container } = render(<AudioPlayer src={SRC} title="t" />);
    fireEvent.error(container.querySelector("audio")!);
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load"); await userEvent.click(screen.getByRole("button", { name: "Try again" })); expect(play).toHaveBeenCalled();
  });

  it("only one player plays at a time", async () => {
    render(<><AudioPlayer src={SRC} title="first" /><AudioPlayer src={SRC.replace("/1.mp3", "/2.mp3")} title="second" /></>);
    const [p1, p2] = screen.getAllByRole("button", { name: "Play" });
    await userEvent.click(p1!); await screen.findByRole("button", { name: "Pause" }); pause.mockClear();
    await userEvent.click(p2!); // starting the second must pause the first
    await waitFor(() => expect(pause).toHaveBeenCalled());
    expect(screen.getAllByRole("button", { name: "Pause" })).toHaveLength(1);
  });
});

describe("ReciterSelect", () => {
  const list = Array.from({ length: 20 }, (_, i) => ({ id: `ar.r${i}`, name: `Reciter ${i}` }));
  it("groups popular reciters first and reports changes", async () => {
    const onChange = vi.fn(); render(<ReciterSelect value="ar.r0" onChange={onChange} reciters={list} />);
    const sel = screen.getByLabelText("Reciter") as HTMLSelectElement; expect(sel.querySelectorAll("optgroup")).toHaveLength(2); expect(sel.querySelectorAll("optgroup")[0]!.getAttribute("label")).toBe("Popular");
    await userEvent.selectOptions(sel, "ar.r18"); expect(onChange).toHaveBeenCalledWith("ar.r18");
  });
  it("copes with an empty list (still shows the current choice)", () => { render(<ReciterSelect value="ar.alafasy" onChange={() => {}} reciters={[]} />); expect((screen.getByLabelText("Reciter") as HTMLSelectElement).value).toBe("ar.alafasy"); });
});

describe("useReciter", () => {
  it("loads the list, defaults to Alafasy, and remembers the choice in this browser", async () => {
    h.api.mockImplementation(async (p: string) => (p === "/v1/reciters" ? { default: "ar.alafasy", surah: [{ id: "ar.alafasy", name: "Alafasy" }, { id: "ar.x", name: "X" }], ayahIds: [] } : {}));
    const { result } = renderHook(() => useReciter());
    await waitFor(() => expect(result.current.list).toHaveLength(2)); expect(result.current.reciter).toBe("ar.alafasy");
    act(() => result.current.setReciter("ar.x")); expect(result.current.reciter).toBe("ar.x"); expect(localStorage.getItem("deen:reciter")).toBe("ar.x");
  });
});

describe("PlayAyahButton", () => {
  it("fetches the verse URL for the remembered reciter, plays it, and toggles", async () => {
    localStorage.setItem("deen:reciter", "ar.husary");
    h.api.mockResolvedValue({ url: "https://cdn.islamic.network/quran/audio/128/ar.husary/262.mp3" });
    render(<PlayAyahButton surah={2} ayah={255} />);
    await userEvent.click(screen.getByRole("button", { name: "Play verse 2:255" }));
    expect(h.api).toHaveBeenCalledWith("/v1/audio/ayah/2/255?reciter=ar.husary"); await waitFor(() => expect(media.played).toContain("https://cdn.islamic.network/quran/audio/128/ar.husary/262.mp3"));
    await userEvent.click(await screen.findByRole("button", { name: "Pause verse 2:255" })); await waitFor(() => expect(screen.getByRole("button", { name: "Play verse 2:255" })).toBeInTheDocument());
  });
  it("tells the user when the verse cannot be played", async () => {
    h.api.mockRejectedValue(new Error("down")); render(<PlayAyahButton surah={1} ayah={1} />);
    await userEvent.click(screen.getByRole("button", { name: "Play verse 1:1" })); await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith("Could not play this verse"));
  });
});

describe("verse-by-verse playback (useAyahPlayback)", () => {
  const ayahs = [1, 2, 3].map((n) => ({ ayah: n, url: `https://cdn/v/${n}.mp3` }));
  function Harness({ list }: { list: typeof ayahs }) {
    const pb = useAyahPlayback(list);
    return <div><p data-testid="s">{`${pb.current ?? "none"}:${pb.playing}`}</p><button onClick={() => void pb.play(1)}>play1</button><button onClick={pb.next}>next</button><button onClick={pb.prev}>prev</button><button onClick={pb.stop}>stop</button></div>;
  }
  const el = () => (HTMLMediaElement.prototype.play as any).mock.contexts.at(-1) as HTMLAudioElement;
  it("plays a verse, advances automatically through the surah, and stops after the last", async () => {
    render(<Harness list={ayahs} />);
    await userEvent.click(screen.getByText("play1")); await waitFor(() => expect(screen.getByTestId("s")).toHaveTextContent("1:true")); expect(media.played.at(-1)).toBe("https://cdn/v/1.mp3");
    act(() => { el().dispatchEvent(new Event("ended")); }); await waitFor(() => expect(screen.getByTestId("s")).toHaveTextContent("2:")); expect(media.played.at(-1)).toBe("https://cdn/v/2.mp3");
    act(() => { el().dispatchEvent(new Event("ended")); }); await waitFor(() => expect(screen.getByTestId("s")).toHaveTextContent("3:")); expect(media.played.at(-1)).toBe("https://cdn/v/3.mp3");
    act(() => { el().dispatchEvent(new Event("ended")); }); await waitFor(() => expect(screen.getByTestId("s")).toHaveTextContent("none:false"));
  });
  it("next/prev move between verses, never past the ends; stop clears", async () => {
    render(<Harness list={ayahs} />);
    await userEvent.click(screen.getByText("play1")); await userEvent.click(screen.getByText("prev")); expect(media.played.at(-1)).toBe("https://cdn/v/1.mp3"); // no verse 0
    await userEvent.click(screen.getByText("next")); await waitFor(() => expect(media.played.at(-1)).toBe("https://cdn/v/2.mp3"));
    await userEvent.click(screen.getByText("stop")); expect(screen.getByTestId("s")).toHaveTextContent("none:false");
  });
  it("resets when the audio source list changes (e.g. a different reciter)", async () => {
    const { rerender } = render(<Harness list={ayahs} />);
    await userEvent.click(screen.getByText("play1")); await waitFor(() => expect(screen.getByTestId("s")).toHaveTextContent("1:true"));
    rerender(<Harness list={ayahs.map((a) => ({ ...a, url: a.url.replace("/v/", "/w/") }))} />); await waitFor(() => expect(screen.getByTestId("s")).toHaveTextContent("none:false"));
  });
  it("starting verse playback pauses other audio", async () => {
    render(<><Harness list={ayahs} /><AudioPlayer src={SRC} title="surah" /></>);
    await userEvent.click(screen.getByRole("button", { name: "Play" })); await screen.findByRole("button", { name: "Pause" });
    await userEvent.click(screen.getByText("play1")); await waitFor(() => expect(screen.queryByRole("button", { name: "Pause" })).not.toBeInTheDocument());
    void announcePlaying; void useState;
  });
});
