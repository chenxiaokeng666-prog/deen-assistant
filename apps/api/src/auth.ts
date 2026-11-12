import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import * as schema from "@deen/db";
import type { Db } from "@deen/db";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import bcrypt from "bcryptjs";
import { APIError } from "better-auth/api";
import { eq, profile } from "@deen/db";
import { resetEmail, type Mailer } from "./mail.js";
import { recordError } from "./errors.js";
import type { Settings } from "./settings.js";

export function createAuth(db: Db, mailer: Mailer | null = null, settings?: Settings) {
  const social: Record<string, { clientId: string; clientSecret: string; redirectURI?: string }> = {};
  // Google: the web app signs in with Google Identity Services and sends the ID token (as the legacy app did),
  // so no redirect URI is involved. GitHub: reuse the callback URL already registered with the legacy GitHub app.
  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
    social.google = { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET };
  if (process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET)
    social.github = { clientId: process.env.GITHUB_CLIENT_ID, clientSecret: process.env.GITHUB_CLIENT_SECRET, redirectURI: `${process.env.APP_URL}/api/auth/github/callback` };
  return betterAuth({
    database: drizzleAdapter(db, { provider: "pg", schema }),
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL: process.env.API_URL ?? "http://localhost:4000",
    trustedOrigins: [process.env.APP_URL ?? "http://localhost:3000"],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      resetPasswordTokenExpiresIn: 60 * 60,
      // Not awaited on purpose: response time must not reveal whether the address has an account.
      sendResetPassword: async ({ user, url }: { user: { email: string; name: string }; url: string }) => {
        if (!mailer) { console.warn("password reset requested but SMTP is not configured; no email sent"); return; }
        void mailer.send({ to: user.email, ...resetEmail(user.name, url) }).catch((e) => recordError("reset-email", e));
      },
      password: {
        hash: (password: string) => hashPassword(password),
        // Legacy Laravel accounts carry bcrypt ($2y$) hashes; new accounts use Better Auth's scrypt.
        verify: async ({ hash, password }: { hash: string; password: string }) =>
          hash.startsWith("$2") ? bcrypt.compare(password, hash) : verifyPassword({ hash, password }),
      },
    },
    socialProviders: social,
    // Existing users are matched by provider id, then by verified email; failures return to our own login page.
    account: { accountLinking: { enabled: true, trustedProviders: ["google", "github"] } },
    advanced: { ipAddress: { ipAddressHeaders: ["x-forwarded-for"] } }, // nginx sets it; avoids one shared rate-limit bucket
    databaseHooks: {
      // Admin switch: no new accounts (existing users and their sign-ins are unaffected)
      user: { create: { before: async (u) => { if (settings && settings.get("signups_enabled") === false) throw new APIError("FORBIDDEN", { message: "New sign-ups are currently closed." }); return { data: u }; } } },
      // A disabled account cannot start a new session, whichever way it signs in
      session: { create: { before: async (sess) => {
        const [p] = await db.select({ active: profile.isActive }).from(profile).where(eq(profile.userId, sess.userId));
        if (p && p.active === false) throw new APIError("FORBIDDEN", { message: "This account has been disabled. Please contact support." });
        return { data: sess };
      } } },
    },
    onAPIError: { errorURL: "/auth/login" },
  });
}
export type Auth = ReturnType<typeof createAuth>;
