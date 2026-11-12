import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { groupChats, Sidebar } from "./Sidebar";

vi.mock("next/link", () => ({ default: ({ children, href }: any) => <a href={href}>{children}</a> }));
const NOW = new Date(2026, 10, 13, 15, 0); // Fri 13 Nov 2026, local
const at = (daysAgo: number, h = 9) => new Date(2026, 10, 13 - daysAgo, h).toISOString();
const row = (id: string, title: string, daysAgo: number) => ({ id, title, createdAt: at(daysAgo) });

describe("groupChats", () => {
  it("buckets by calendar day: Today, Yesterday, Previous 7 days, Earlier", () => {
    const g = groupChats([row("a", "t", 0), row("b", "y", 1), row("c", "w", 5), row("d", "o", 20), row("e", "edge", 7)], NOW);
    expect(g.map((x) => [x.label, x.items.map((i) => i.id)])).toEqual([["Today", ["a"]], ["Yesterday", ["b"]], ["Previous 7 days", ["c", "e"]], ["Earlier", ["d"]]]);
  });
  it("omits empty groups", () => expect(groupChats([row("a", "t", 0)], NOW).map((g) => g.label)).toEqual(["Today"]));
});

describe("Sidebar", () => {
  const chats = [row("1", "Patience in the Quran", 0), row("2", "Zakat on gold", 2)];
  const mk = (over = {}) => { const p = { chats, activeId: "1", loggedIn: true, loading: false, onSelect: vi.fn(), onNew: vi.fn(), onDelete: vi.fn(), ...over }; render(<Sidebar {...p} />); return p; };

  it("lists conversations, marks the active one, and selects/creates/deletes", async () => {
    const p = mk();
    expect(screen.getByRole("button", { name: "Patience in the Quran" })).toHaveAttribute("aria-current", "page");
    await userEvent.click(screen.getByRole("button", { name: "Zakat on gold" })); expect(p.onSelect).toHaveBeenCalledWith("2");
    await userEvent.click(screen.getByRole("button", { name: "New chat" })); expect(p.onNew).toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Delete chat Zakat on gold" })); expect(p.onDelete).toHaveBeenCalledWith(chats[1]);
  });

  it("filters by search text", async () => {
    mk(); await userEvent.type(screen.getByLabelText("Search chats"), "zakat");
    expect(screen.queryByText("Patience in the Quran")).not.toBeInTheDocument(); expect(screen.getByText("Zakat on gold")).toBeInTheDocument();
  });

  it("invites signed-out visitors to sign in instead of listing chats", () => {
    mk({ loggedIn: false, chats: [] });
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/auth/login"); expect(screen.queryByLabelText("Search chats")).not.toBeInTheDocument();
  });
});
