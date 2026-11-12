import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import * as schema from "@deen/db";
import type { Db } from "@deen/db";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import bcrypt from "bcryptjs";

export function createAuth(db: Db) {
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
    onAPIError: { errorURL: "/auth/login" },
  });
}
export type Auth = ReturnType<typeof createAuth>;
