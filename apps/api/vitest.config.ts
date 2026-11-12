import { defineConfig } from "vitest/config";

// The API tests are integration tests against a real Postgres (with the corpus loaded). Without DATABASE_URL
// (e.g. a fresh CI runner) they are skipped instead of failing on import.
export default defineConfig({
  test: { include: ["src/**/*.test.ts"], exclude: process.env.DATABASE_URL ? [] : ["src/**/*.test.ts"], passWithNoTests: true },
});
