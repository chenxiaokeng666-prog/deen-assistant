import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const calls: string[] = [];
const respond: Record<string, any> = {};
vi.mock("@/lib/api", () => ({
  API: "http://x",
  api: vi.fn(async (path: string, init?: any) => {
    calls.push(`${init?.method ?? "GET"} ${path}`);
    const key = Object.keys(respond).find((k) => path.startsWith(k));
    if (!key) throw Object.assign(new Error("forbidden"), { status: 403 });
    const v = respond[key];
    if (v instanceof Error) throw v;
    return typeof v === "function" ? v(path, init) : v;
  }),
}));
vi.mock("@/components/require-auth", () => ({ RequireAuth: ({ children }: any) => <>{children}</> }));

import AdminPage from "@/app/admin/page";

const user = { id: "u1", name: "Aisha", email: "aisha@mail.test", role: "user", is_active: true, legacy: false, providers: ["credential"], chats: 2, questions: 5, last_activity: null, created_at: "2026-01-01T00:00:00Z", placeholderEmail: false };

beforeEach(() => {
  calls.length = 0; for (const k of Object.keys(respond)) delete respond[k];
  window.history.replaceState(null, "", "/admin");
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

describe("admin console", () => {
  it("shows an access-denied message to non-admins and loads no data", async () => {
    respond["/v1/me"] = { id: "u1", role: "user" };
    render(<AdminPage />);
    expect(await screen.findByText(/do not have access/i)).toBeTruthy();
    expect(calls.some((c) => c.includes("/stats"))).toBe(false);
  });

  it("lets an admin switch sections and search users", async () => {
    respond["/v1/me"] = { id: "a1", role: "admin" };
    respond["/v1/admin/system"] = { warnings: [], errors: [], admins: [], config: {}, mail: { configured: true, sent: 0, failed: 0 }, retrieval: { loaded: true, passages: 3 }, server: { uptimeSec: 5, node: "v22", rssMB: 1, heapMB: 1, pid: 1 }, db: { sizeMB: 1, counts: {}, embeddedPassages: 0, sources: [] } };
    respond["/v1/admin/stats"] = { days: 30, perDay: [], performance: { answers: 0, input_tokens: "0", output_tokens: "0" }, retrievalModes: [], feedback: { up: 0, down: 0, open_reports: 0 }, users: { total: 9, new_in_window: 1, native: 2 }, unansweredQuestions: 0 };
    respond["/v1/admin/users"] = { total: 1, page: 1, pageSize: 25, items: [user] };
    render(<AdminPage />);
    expect(await screen.findByText("Admin console")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Users" }));
    expect(await screen.findByText("Aisha")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Search users"), { target: { value: "ais" } });
    await waitFor(() => expect(calls.some((c) => c.includes("/v1/admin/users?") && c.includes("q=ais") && c.includes("page=1"))).toBe(true));
    expect(window.location.hash).toBe("#users");
  });

  it("hides role change, delete and settings editing from a plain admin", async () => {
    respond["/v1/me"] = { id: "a1", role: "admin" };
    respond["/v1/admin/system"] = {};
    respond["/v1/admin/users/u1"] = { ...user, active_sessions: 1, last_session: null, locale: null, madhhab: null, place_name: null, reciter: null, thumbs_up: 0, thumbs_down: 0, bookmarks: 0, hifz_cards: 0, legacy_agent_chats: 0, recentChats: [] };
    respond["/v1/admin/users"] = { total: 1, page: 1, pageSize: 25, items: [user] };
    respond["/v1/admin/settings"] = { chat_daily_limit: { value: 100, default: 100, kind: "int", min: 1, max: 10000, help: "Questions per day" } };
    render(<AdminPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Users" }));
    fireEvent.click(await screen.findByText("Aisha"));
    expect(await screen.findByRole("button", { name: "Disable account" })).toBeTruthy();
    expect(screen.queryByLabelText("Change role")).toBeNull();
    expect(screen.queryByText("Delete user")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(await screen.findByText(/Only a super-admin/i)).toBeTruthy();
    expect((screen.getByLabelText("Questions per day") as HTMLInputElement).disabled).toBe(true);
  });

  it("requires the exact email before enabling delete for a super-admin", async () => {
    respond["/v1/me"] = { id: "s1", role: "super-admin" };
    respond["/v1/admin/system"] = {};
    respond["/v1/admin/users/u1"] = { ...user, active_sessions: 0, last_session: null, locale: null, madhhab: null, place_name: null, reciter: null, thumbs_up: 0, thumbs_down: 0, bookmarks: 0, hifz_cards: 0, legacy_agent_chats: 0, recentChats: [] };
    respond["/v1/admin/users"] = { total: 1, page: 1, pageSize: 25, items: [user] };
    render(<AdminPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Users" }));
    fireEvent.click(await screen.findByText("Aisha"));
    const del = await screen.findByRole("button", { name: "Delete user" });
    expect((del as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Confirm email"), { target: { value: "AISHA@mail.test" } });
    expect((del as HTMLButtonElement).disabled).toBe(false);
  });

  it("triages a report with a note", async () => {
    respond["/v1/me"] = { id: "a1", role: "admin" };
    respond["/v1/admin/system"] = {};
    const item = { id: 7, createdAt: "2026-01-01T00:00:00Z", reason: "wrong", status: "open", adminNote: null, messageId: 3, chatId: "c1", answer: "An answer", question: "A question", regenerated: false, userEmail: "x@y.test", citations: null };
    respond["/v1/admin/reports"] = (path: string, init?: any) => (init?.method === "PATCH" ? { ok: true } : { total: 1, page: 1, pageSize: 25, items: [item] });
    window.history.replaceState(null, "", "/admin#reports");
    render(<AdminPage />);
    fireEvent.change(await screen.findByLabelText("Note"), { target: { value: "fixed source" } });
    fireEvent.click(screen.getByRole("button", { name: "Mark resolved" }));
    await waitFor(() => expect(calls).toContain("PATCH /v1/admin/reports/7"));
  });
});
