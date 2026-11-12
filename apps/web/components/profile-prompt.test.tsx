import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({ api: vi.fn(), toast: { error: vi.fn(), success: vi.fn() }, setLocale: vi.fn() }));
vi.mock("@/lib/api", () => ({ api: h.api }));
vi.mock("sonner", () => ({ toast: h.toast }));
vi.mock("@/lib/i18n", () => ({ useI18n: () => ({ locale: "en", setLocale: h.setLocale, t: (k: string) => k }) }));
import { ProfilePrompt } from "./profile-prompt";

const GEO = { name: "Dhaka, Dhaka Metropolitan, Dhaka District", lat: 23.76, lng: 90.39, timeZone: "Asia/Dhaka" };
const incomplete = { id: "u1", locale: "en", madhhab: "none", address: null, placeName: null };
function serve(me: any, over: Record<string, any> = {}) {
  h.api.mockImplementation(async (path: string, init?: any) => {
    if (path === "/v1/me" && !init) return me;
    if (path.startsWith("/v1/geocode")) { if (over.geocode instanceof Error) throw over.geocode; return GEO; }
    if (path === "/v1/me" && init?.method === "PUT") { if (over.put instanceof Error) throw over.put; return { ok: true }; }
    return {};
  });
}
beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });

describe("ProfilePrompt", () => {
  it("asks users with an incomplete profile", async () => { serve(incomplete); render(<ProfilePrompt />); expect(await screen.findByRole("dialog", { name: "Complete your profile" })).toBeInTheDocument(); });

  it("does not ask users who already set a madhhab and a location, or who were asked before", async () => {
    serve({ ...incomplete, madhhab: "hanafi", placeName: "Dhaka" }); const a = render(<ProfilePrompt />); await waitFor(() => expect(h.api).toHaveBeenCalled()); expect(screen.queryByRole("dialog")).not.toBeInTheDocument(); a.unmount();
    localStorage.setItem("deen:profile-prompt:u1", "skipped"); serve(incomplete); render(<ProfilePrompt />); await new Promise((r) => setTimeout(r, 50)); expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("saves madhhab, language and a geocoded location, applies the language and remembers the place", async () => {
    serve(incomplete); render(<ProfilePrompt />);
    await userEvent.selectOptions(await screen.findByLabelText("Madhhab"), "hanafi"); await userEvent.selectOptions(screen.getByLabelText("Interface language"), "bn"); await userEvent.type(screen.getByLabelText("City or area"), "Dhaka");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith("Profile updated"));
    const put = h.api.mock.calls.find((c) => c[0] === "/v1/me" && c[1]?.method === "PUT")!; expect(put[1].json).toEqual({ madhhab: "hanafi", locale: "bn", address: "Dhaka", latitude: 23.76, longitude: 90.39, placeName: GEO.name });
    expect(h.setLocale).toHaveBeenCalledWith("bn"); expect(JSON.parse(localStorage.getItem("deen:place")!)).toMatchObject({ lat: 23.76, timeZone: "Asia/Dhaka" });
    expect(localStorage.getItem("deen:profile-prompt:u1")).toBe("saved"); await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("still saves when the location service is down (no coordinates sent)", async () => {
    serve(incomplete, { geocode: new Error("503") }); render(<ProfilePrompt />);
    await userEvent.type(await screen.findByLabelText("City or area"), "Somewhere"); await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(h.toast.success).toHaveBeenCalled()); const put = h.api.mock.calls.find((c) => c[1]?.method === "PUT")!; expect(put[1].json).toEqual({ madhhab: "none", locale: "en", address: "Somewhere" });
  });

  it("keeps the dialog open and reports an error when saving fails", async () => {
    serve(incomplete, { put: new Error("500") }); render(<ProfilePrompt />); await userEvent.click(await screen.findByRole("button", { name: "Save" }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith("Could not save your profile")); expect(screen.getByRole("dialog")).toBeInTheDocument(); expect(localStorage.getItem("deen:profile-prompt:u1")).toBeNull();
  });

  it("Skip and Escape both dismiss it for good", async () => {
    serve(incomplete); const a = render(<ProfilePrompt />); await userEvent.click(await screen.findByRole("button", { name: "Skip" }));
    expect(localStorage.getItem("deen:profile-prompt:u1")).toBe("skipped"); await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument()); a.unmount();
    localStorage.clear(); serve(incomplete); render(<ProfilePrompt />); await screen.findByRole("dialog"); await userEvent.keyboard("{Escape}"); expect(localStorage.getItem("deen:profile-prompt:u1")).toBe("skipped");
  });
});
