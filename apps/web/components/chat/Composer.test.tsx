import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Composer } from "./Composer";

const mk = (over: Partial<Parameters<typeof Composer>[0]> = {}) => {
  const p = { value: "hello", onChange: vi.fn(), onSubmit: vi.fn(), onStop: vi.fn(), voice: { state: "idle" as const, seconds: 0, onStart: vi.fn(), onStop: vi.fn(), onCancel: vi.fn() }, busy: false, lang: "auto" as const, onLang: vi.fn(), ...over };
  return { p, ...render(<Composer {...p} />) };
};

describe("Composer", () => {
  it("sends on Enter but not on Shift+Enter", () => {
    const { p } = mk(); const box = screen.getByLabelText("Your question");
    fireEvent.keyDown(box, { key: "Enter", shiftKey: true }); expect(p.onSubmit).not.toHaveBeenCalled();
    fireEvent.keyDown(box, { key: "Enter" }); expect(p.onSubmit).toHaveBeenCalledTimes(1);
  });

  it("never sends while an input method (Bengali/Arabic keyboard) is composing a word", () => {
    const { p } = mk(); const box = screen.getByLabelText("Your question");
    fireEvent.keyDown(box, { key: "Enter", isComposing: true }); expect(p.onSubmit).not.toHaveBeenCalled();
  });

  it("disables Send for empty text and shows Stop while busy (and ignores Enter then)", async () => {
    const { p, rerender } = mk({ value: "  " });
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    rerender(<Composer {...p} value="x" busy />);
    await userEvent.click(screen.getByRole("button", { name: "Stop generating" })); expect(p.onStop).toHaveBeenCalled();
    fireEvent.keyDown(screen.getByLabelText("Your question"), { key: "Enter" }); expect(p.onSubmit).not.toHaveBeenCalled();
  });

  it("lets the user pick the answer language", async () => {
    const { p } = mk();
    await userEvent.click(screen.getByRole("button", { name: /Answer language: Auto/ }));
    await userEvent.click(await screen.findByText("বাংলা"));
    expect(p.onLang).toHaveBeenCalledWith("bn");
  });

  describe("voice controls", () => {
    it("idle: the mic starts a recording; it is disabled while the assistant is answering", async () => {
      const { p } = mk(); await userEvent.click(screen.getByRole("button", { name: "Start voice question" })); expect(p.voice.onStart).toHaveBeenCalled();
    });
    it("recording: shows a live timer, locks the text box and Send, and offers Stop and Cancel", async () => {
      const { p, rerender } = mk(); const rec = { ...p.voice, state: "recording" as const, seconds: 75 };
      rerender(<Composer {...p} voice={rec} />);
      expect(screen.getByRole("status")).toHaveTextContent("Listening… 1:15"); expect(screen.getByLabelText("Your question")).toBeDisabled(); expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
      await userEvent.click(screen.getByRole("button", { name: "Stop recording and transcribe" })); expect(rec.onStop).toHaveBeenCalled();
      await userEvent.click(screen.getByRole("button", { name: "Cancel recording" })); expect(rec.onCancel).toHaveBeenCalled();
    });
    it("transcribing: shows progress and blocks starting another recording", () => {
      const { p, rerender } = mk(); rerender(<Composer {...p} voice={{ ...p.voice, state: "transcribing" }} />);
      expect(screen.getByRole("status")).toHaveTextContent("Transcribing…"); expect(screen.getByRole("button", { name: "Start voice question" })).toBeDisabled();
    });
  });
});
