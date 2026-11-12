import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({ session: { data: null as any }, role: "user", path: "/" }));
vi.mock("@/lib/auth-client", () => ({ authClient: { useSession: () => h.session, signOut: vi.fn() } }));
vi.mock("next/navigation", () => ({ usePathname: () => h.path, useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/link", () => ({ default: ({ children, href, ...r }: any) => <a href={href} {...r}>{children}</a> }));
vi.mock("@/lib/api", () => ({ API: "", api: vi.fn(async (p: string) => (p === "/v1/me" ? { role: h.role, locale: "en" } : {})) }));
vi.mock("@/components/theme-toggle", () => ({ ThemeToggle: () => <button aria-label="Theme" /> }));

import { MainNav } from "./main-nav";
import { BottomNav } from "./bottom-nav";
import { Landing } from "./landing";
import { I18nProvider } from "@/lib/i18n";

const wrap = (ui: React.ReactNode) => render(<I18nProvider>{ui}</I18nProvider>);
const names = (el: HTMLElement) => within(el).getAllByRole("link").map((a) => a.textContent?.trim());
beforeEach(() => { h.session.data = null; h.role = "user"; h.path = "/"; try { localStorage.clear(); localStorage.setItem("locale", "en"); } catch { /* ignore */ } });

describe("navigation", () => {
  it("shows the same primary links to visitors and signed-in users", async () => {
    wrap(<MainNav />);
    const out = names(screen.getByRole("navigation", { name: "Main navigation" }));
    expect(out).toEqual(["Chat", "Quran", "Tools", "Hifz"]);
    h.session.data = { user: { name: "Aisha Rahman", image: null } };
    document.body.innerHTML = ""; wrap(<MainNav />);
    expect(names(screen.getByRole("navigation", { name: "Main navigation" }))).toEqual(out);
  });

  it("offers sign-in and sign-up to visitors and an account menu to members", async () => {
    wrap(<MainNav />);
    expect(screen.getAllByRole("link", { name: /sign in/i }).length).toBeGreaterThan(0); expect(screen.getByRole("link", { name: /create account/i })).toBeInTheDocument(); // full label on wide screens, short one on phones
    document.body.innerHTML = ""; h.session.data = { user: { name: "Aisha Rahman", image: null } }; wrap(<MainNav />);
    expect(screen.queryByRole("link", { name: /create account/i })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(await screen.findByRole("menuitem", { name: /sign out/i })).toBeInTheDocument();
    for (const l of ["Saved", "Questions", "How it works", "About", "Contact", "Privacy"]) expect(screen.getByRole("menuitem", { name: l })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Admin" })).toBeNull();
  });

  it("marks the current section", () => {
    h.path = "/quran/2"; wrap(<MainNav />);
    expect(screen.getByRole("link", { name: "Quran" })).toHaveAttribute("aria-current", "page"); expect(screen.getByRole("link", { name: "Chat" })).not.toHaveAttribute("aria-current");
  });

  it("phone tab bar has the four sections plus More, and More holds the rest", async () => {
    wrap(<BottomNav />);
    const bar = screen.getByRole("navigation", { name: "Main navigation" });
    expect(names(bar)).toEqual(["Chat", "Quran", "Tools", "Hifz"]); expect(within(bar).getByRole("button", { name: "More" })).toBeInTheDocument();
    await userEvent.click(within(bar).getByRole("button", { name: "More" }));
    const sheet = await screen.findByRole("dialog");
    for (const l of ["Saved", "Questions", "How it works", "About", "Contact", "Install app", "Privacy"]) expect(within(sheet).getByRole("link", { name: l })).toBeInTheDocument();
    expect(within(sheet).getByRole("link", { name: /sign in/i })).toBeInTheDocument();
    expect(within(sheet).queryByRole("link", { name: "Admin" })).toBeNull();
  });

  it("shows Admin only to administrators", async () => {
    h.session.data = { user: { name: "Admin User", image: null } }; h.role = "admin";
    wrap(<BottomNav />);
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    expect(await within(await screen.findByRole("dialog")).findByRole("link", { name: "Admin" })).toBeInTheDocument();
  });

  it("translates the labels", () => {
    localStorage.setItem("locale", "bn"); wrap(<BottomNav />);
    const bar = screen.getByRole("navigation", { name: "প্রধান মেনু" });
    expect(names(bar)).toEqual(["চ্যাট", "কুরআন", "টুলস", "হিফজ"]);
  });
});

describe("landing sections", () => {
  it("are shown to visitors and hidden for signed-in users", () => {
    wrap(<Landing />);
    expect(screen.getByTestId("landing")).toBeInTheDocument(); expect(screen.getByText("Answers you can check")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /create free account/i })).toHaveAttribute("href", "/auth/register");
    document.body.innerHTML = ""; h.session.data = { user: { name: "X", image: null } }; wrap(<Landing />);
    expect(screen.queryByTestId("landing")).toBeNull();
  });
});
