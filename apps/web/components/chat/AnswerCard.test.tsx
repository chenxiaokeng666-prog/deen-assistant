import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AnswerCard } from "./AnswerCard";
import type { Msg } from "@/lib/chat-types";

vi.mock("@/lib/api", () => ({ api: vi.fn(async () => ({ ok: true })), streamChat: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));

const src = (n: number) => ({ ref: `quran:2:${n}`, text: `Translation ${n}`, arabic: `عربي ${n}` });
const base: Msg = { id: "a1", dbId: 5, role: "assistant", content: "Patience is rewarded [quran:2:1] and [quran:2:2].", citations: [1, 2, 3, 4, 5].map(src), followups: ["What is sabr?", "How to be patient?"], rating: 0 };
const props = (over: Partial<Parameters<typeof AnswerCard>[0]> = {}) => ({ msg: base, isLast: true, busy: false, onFollowup: vi.fn(), onRegenerate: vi.fn(), onRate: vi.fn(), ...over });

describe("AnswerCard", () => {
  it("turns verified citation tokens into clickable chips and shows only the top 3 sources inline", () => {
    render(<AnswerCard {...props()} />);
    expect(screen.getAllByRole("button", { name: "Quran 2:1" }).length).toBeGreaterThan(0); // chip in the text
    const sources = screen.getByRole("region", { name: "Sources" });
    expect(within(sources).getAllByText(/^Translation/)).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Show 2 more sources" })).toBeInTheDocument();
  });

  it("reveals the remaining sources on demand", async () => {
    render(<AnswerCard {...props()} />);
    await userEvent.click(screen.getByRole("button", { name: "Show 2 more sources" }));
    expect(within(screen.getByRole("region", { name: "Sources" })).getAllByText(/^Translation/)).toHaveLength(5);
  });

  it("shows no sources, actions or follow-ups while still streaming, and renders citation tokens as plain labels", () => {
    render(<AnswerCard {...props({ msg: { ...base, streaming: true, citations: undefined } })} />);
    expect(screen.queryByRole("region", { name: "Sources" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Helpful" })).not.toBeInTheDocument();
    expect(screen.queryByText("What is sabr?")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Quran 2:1" })).not.toBeInTheDocument();
    expect(screen.getAllByText("Quran 2:1").length).toBeGreaterThan(0);
  });

  it("sends thumbs-up, toggles it off, and collects an optional reason for thumbs-down", async () => {
    const p = props(); const { rerender } = render(<AnswerCard {...p} />);
    await userEvent.click(screen.getByRole("button", { name: "Helpful" }));
    expect(p.onRate).toHaveBeenLastCalledWith(1);
    rerender(<AnswerCard {...p} msg={{ ...base, rating: 1 }} />);
    await userEvent.click(screen.getByRole("button", { name: "Helpful" }));
    expect(p.onRate).toHaveBeenLastCalledWith(0);

    await userEvent.click(screen.getByRole("button", { name: "Not helpful" }));
    await userEvent.type(screen.getByPlaceholderText(/Describe the problem/), "wrong ruling");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(p.onRate).toHaveBeenLastCalledWith(-1, "wrong ruling");
  });

  it("disables feedback until the answer has been saved (no database id yet)", () => {
    render(<AnswerCard {...props({ msg: { ...base, dbId: undefined } })} />);
    expect(screen.getByRole("button", { name: "Helpful" })).toBeDisabled();
  });

  it("offers follow-ups and regenerate only on the last answer, and not while busy", async () => {
    const p = props(); const { rerender } = render(<AnswerCard {...p} />);
    await userEvent.click(screen.getByRole("button", { name: "What is sabr?" }));
    expect(p.onFollowup).toHaveBeenCalledWith("What is sabr?");
    await userEvent.click(screen.getByRole("button", { name: "Regenerate" }));
    expect(p.onRegenerate).toHaveBeenCalled();

    rerender(<AnswerCard {...p} isLast={false} />);
    expect(screen.queryByRole("button", { name: "Regenerate" })).not.toBeInTheDocument();
    expect(screen.queryByText("What is sabr?")).not.toBeInTheDocument();
    rerender(<AnswerCard {...p} busy />);
    expect(screen.queryByText("What is sabr?")).not.toBeInTheDocument();
  });

  it("does not render raw HTML from the model (no script injection)", () => {
    const { container } = render(<AnswerCard {...props({ msg: { ...base, content: 'Hi <img src=x onerror="alert(1)"> <script>alert(2)</script>', citations: [] } })} />);
    expect(container.querySelector("img")).toBeNull(); expect(container.querySelector("script")).toBeNull();
  });
});
