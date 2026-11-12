import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({
  signInEmail: vi.fn(), signUpEmail: vi.fn(), signInSocial: vi.fn(), hardNavigate: vi.fn(),
  toast: { error: vi.fn(), success: vi.fn(), message: vi.fn() }, push: vi.fn(), refresh: vi.fn(),
}));
vi.mock("@/lib/auth-client", () => ({ authClient: { signIn: { email: h.signInEmail, social: h.signInSocial }, signUp: { email: h.signUpEmail } } }));
vi.mock("@/lib/auth-nav", () => ({ hardNavigate: h.hardNavigate }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: h.push, refresh: h.refresh }) }));
vi.mock("next/link", () => ({ default: ({ children, href }: any) => <a href={href}>{children}</a> }));
vi.mock("sonner", () => ({ toast: h.toast }));
vi.mock("@/components/theme-toggle", () => ({ ThemeToggle: () => null }));
// Google's own button: expose a plain button that "returns" a credential when clicked
vi.mock("@react-oauth/google", () => ({ GoogleLogin: ({ onSuccess, onError }: any) => (<><button onClick={() => onSuccess({ credential: "id-token" })}>google-ok</button><button onClick={() => onSuccess({})}>google-nocred</button><button onClick={() => onError()}>google-err</button></>) }));

import LoginPage from "./login/page";
import RegisterPage from "./register/page";
import { GoogleAuthButton } from "@/components/social-auth";

beforeEach(() => { vi.clearAllMocks(); process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID = "test-client-id"; });

describe("sign-in ends with a full navigation (no stale signed-out view)", () => {
  it("email login: navigates with a full page load on success, never via router.push/refresh", async () => {
    h.signInEmail.mockResolvedValue({ data: { user: {} }, error: null });
    render(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Email Address"), "Amina@Example.com");
    await userEvent.type(screen.getByLabelText("Password"), "secret-pass-1");
    await userEvent.click(screen.getByRole("button", { name: "Login" }));
    await waitFor(() => expect(h.hardNavigate).toHaveBeenCalledWith("/"));
    expect(h.signInEmail).toHaveBeenCalledWith({ email: "amina@example.com", password: "secret-pass-1" }); // email normalized
    expect(h.push).not.toHaveBeenCalled(); expect(h.refresh).not.toHaveBeenCalled();
  });

  it("email login: a wrong password shows an error and stays on the page", async () => {
    h.signInEmail.mockResolvedValue({ data: null, error: { status: 401, message: "Invalid" } });
    render(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Email Address"), "a@b.co"); await userEvent.type(screen.getByLabelText("Password"), "nope-nope");
    await userEvent.click(screen.getByRole("button", { name: "Login" }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith("Invalid email or password"));
    expect(h.hardNavigate).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Login" })).toBeEnabled(); // form usable again
  });

  it("login page links to password reset", () => {
    render(<LoginPage />);
    expect(screen.getByRole("link", { name: "Forgot password?" })).toHaveAttribute("href", "/auth/forgot-password");
  });

  it("registration: navigates fully on success; validates before calling the server", async () => {
    h.signUpEmail.mockResolvedValue({ data: {}, error: null });
    render(<RegisterPage />);
    await userEvent.type(screen.getByLabelText("First Name"), "Amina"); await userEvent.type(screen.getByLabelText("Email Address"), "a@b.co");
    await userEvent.type(screen.getByLabelText("Password"), "longenough1"); await userEvent.type(screen.getByLabelText("Confirm Password"), "different1");
    await userEvent.click(screen.getByRole("button", { name: "Register" }));
    expect(h.toast.error).toHaveBeenCalledWith("Passwords do not match"); expect(h.signUpEmail).not.toHaveBeenCalled();
    await userEvent.clear(screen.getByLabelText("Confirm Password")); await userEvent.type(screen.getByLabelText("Confirm Password"), "longenough1");
    await userEvent.click(screen.getByRole("button", { name: "Register" }));
    await waitFor(() => expect(h.hardNavigate).toHaveBeenCalledWith("/"));
    expect(h.signUpEmail).toHaveBeenCalledWith({ email: "a@b.co", password: "longenough1", name: "Amina" });
  });

  it("Google ID-token login: success navigates fully; failure or a missing credential does not", async () => {
    h.signInSocial.mockResolvedValue({ data: {}, error: null });
    render(<GoogleAuthButton />);
    await userEvent.click(screen.getByText("google-ok"));
    await waitFor(() => expect(h.hardNavigate).toHaveBeenCalledWith("/"));
    expect(h.signInSocial).toHaveBeenCalledWith({ provider: "google", idToken: { token: "id-token" } });

    h.hardNavigate.mockClear(); h.signInSocial.mockResolvedValue({ data: null, error: { message: "Invalid token" } });
    await userEvent.click(screen.getByText("google-ok"));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith("Invalid token"));
    await userEvent.click(screen.getByText("google-nocred")); await userEvent.click(screen.getByText("google-err"));
    expect(h.hardNavigate).not.toHaveBeenCalled();
  });
});
