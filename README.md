# Deen Assistant v2

Cited Islamic Q&A in Bengali, English and Arabic: every answer shows the verbatim Quran/Hadith passages it is based on.
Also: Quran reader with recitation audio, prayer times, Ramadan timetable, Hijri converter, zakat and faraid calculators,
voice questions, Hifz spaced repetition, bookmarks, chat history, share cards, and an admin console.

Live at https://deenassistant.com. This replaced the old Laravel + Agent Zero system, which has been removed
(its data was migrated; a full backup of it was kept outside this repository).

> **Open Source & Contributions Welcome:** Deen Assistant is open-sourced under the [MIT License](LICENSE). Whether you are a developer, designer, translator, or researcher, we would love your help — see the [Roadmap](#roadmap) and [Contributing](#contributing) sections below.

## Contents
1. [Layout](#layout) · 2. [Run locally](#run-locally) · 3. [Configuration](#configuration) · 4. [Production](#production)
5. [Deploying a change](#deploying-a-change) · 6. [Admin console](#admin-console) · 7. [Operations](#operations)
8. [Troubleshooting](#troubleshooting) · 9. [Features and API](#features-and-api) · 10. [Design notes](#design-notes) · 11. [Known limits](#known-limits) · 12. [Roadmap](#roadmap) · 13. [Contributing](#contributing) · 14. [License](#license)

## Layout

| Path | What |
|---|---|
| `apps/web` | Next.js 15 PWA (React 19, shadcn/ui, Tailwind 3): chat with live streaming, Quran pages, tools, auth pages, profile, admin console |
| `apps/api` | Hono API: Better Auth, SSE chat, audio/voice, tools endpoints, admin API, rate limits, settings |
| `packages/ai` | Gemini agent (Vercel AI SDK), hybrid retrieval, citation verifier, tools (audio, dates, prayer, Ramadan, zakat, faraid), transcription |
| `packages/db` | Drizzle schema and migrations (Postgres) |
| `packages/shared` | Types, locale detection, Quran data (surah names, reciters), audio URL helpers |
| `packages/corpus` | Ingest Quran (ar/en/bn) and six hadith collections, and embed passages |
| `packages/legacy` | Idempotent importer from the old system (kept for reference; the old MySQL source is no longer needed) |
| `packages/evals` | Retrieval set, agent checks, tool checks, verifier and fatwa-referral checks |
| `infra` | nginx configs, pm2 ecosystem, `backup-db.sh`, Dockerfiles, `cutover.sh` (historical, used once to switch from the old system) |

Stack: pnpm + Turborepo, TypeScript throughout, Postgres (no pgvector), Gemini models, Better Auth.

## Run locally
Requirements: Node 22+, pnpm, a Postgres database, a Gemini API key.
```
cp .env.example .env            # fill in DATABASE_URL, GOOGLE_GENERATIVE_AI_API_KEY, BETTER_AUTH_SECRET
pnpm install && pnpm build
pnpm --filter @deen/db migrate
pnpm --filter @deen/corpus ingest && pnpm --filter @deen/corpus embed     # embed is resumable
pnpm --filter @deen/api dev     # http://localhost:4000
pnpm --filter @deen/web dev     # http://localhost:3000
```
Tests and checks:
```
pnpm typecheck
pnpm test                       # API integration tests need DATABASE_URL and the ingested corpus; they skip without it
pnpm --filter @deen/evals eval            # retrieval recall (no LLM calls)
pnpm --filter @deen/evals eval:agent      # live agent checks (calls the LLM)
pnpm --filter @deen/evals eval:agent -- --tools   # tool-use checks (calls the LLM)
```
API tests create `@example.test` accounts and delete them afterwards. Never point them at a database you care about without checking
`select count(*) from "user" where email like '%@example.test'` returns 0 afterwards.

## Configuration
Development reads `.env`; production reads `.env.production` (mode 600, never committed). Both are git-ignored; `.env.example` lists the keys.

| Key | Needed | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Postgres connection string |
| `GOOGLE_GENERATIVE_AI_API_KEY` | yes | Gemini (answers, embeddings, voice transcription) |
| `BETTER_AUTH_SECRET` | yes | Session signing. Changing it signs everyone out |
| `APP_URL` | yes | Public web origin (`https://deenassistant.com`). Used for CORS and as the trusted origin |
| `API_URL` | yes | Public API origin used to build OAuth redirect URLs (same origin in production) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | for reminders | Web Push keys (generate with `node -e 'console.log(require("web-push").generateVAPIDKeys())'` from `apps/api`). Without them the push endpoints answer 503 and nothing is sent. Do not change them once users have subscribed |
| `NEXT_PUBLIC_API_URL` | build time | **Baked into the web build.** Empty in production (same origin). If unset the build falls back to `http://localhost:4000`, which breaks the live site |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_ID/SECRET` | for Google login | Same client ID as the old site, so existing Google users keep their accounts |
| `GITHUB_CLIENT_ID/SECRET` | for GitHub login | The legacy callback path `/api/v1/auth/github/callback` is routed by nginx |
| `SMTP_HOST/PORT/SECURE/USER/PASS`, `MAIL_FROM` | for password reset | Gmail needs an app password. Failures appear on the admin System page |
| `GEMINI_MODEL`, `GEMINI_THINKING`, `AGENT_RETRIEVAL` | optional | Model (default `gemini-3.8-flash`), thinking level (`low`), retrieval mode `auto`, `pre` or `tool` |
| `GEMINI_TRANSCRIBE_MODEL` | optional | Voice model (default `gemini-3.5-flash`) |
| `CHAT_DAILY_LIMIT`, `VOICE_HOURLY_LIMIT` | optional | Initial limits. After first use they are changed in the admin Settings tab and stored in the database |
| `APP_TIMEZONE` | optional | What "today" means when the user's place is unknown (default `Asia/Dhaka`). Used for the Hijri date, ayah and hadith of the day, the assistant's date awareness and the Friday email |
| `PORT` | optional | API port (4000) |

## Production
Single origin behind nginx on the VPS:
- `/` goes to Next.js on `127.0.0.1:3000`
- `/v1/*` and `/api/auth/*` go to the Hono API on `127.0.0.1:4000` (SSE chat has buffering off)
- nginx config: `infra/nginx/`, installed as `/etc/nginx/sites-available/deen-assistant-main.conf` with the shared snippet `/etc/nginx/deen-v2-proxy.conf`; TLS via Certbot.

Processes run under pm2 from `infra/ecosystem.config.cjs`: `deen-v2-api` (runs `apps/api/dist/index.js`, restarts above 1 GB) and `deen-v2-web`.
Both load secrets with `node --env-file=.env.production`. **The API runs compiled code from `dist/`, so rebuild before restarting.**
The API loads about 40k passage embeddings (about 190 MB) into memory at start and is slow to answer for roughly 10 seconds after a restart.

Database: the host Postgres, database `deen`. Migrations are in `packages/db/drizzle` and are applied with `pnpm --filter @deen/db migrate` (idempotent).

## Deploying a change
Use the script. It exists because three earlier hand-deploys took the site down: building without `.env.production` baked `localhost:4000` into the web app, restarting from a shell with the development `.env` made social login return 403, and a failed `next build` deleted the live `.next` folder.

```
cd ~/deen-assistant-v2
bash infra/deploy.sh --pull          # pull, install, typecheck, back up + migrate, build, swap, restart, verify
bash infra/deploy.sh --pull --test   # also run the test suites first (needs DATABASE_URL in .env)
bash infra/deploy.sh --no-migrate    # skip the backup and migrations
```
What it does, in order, and stops at the first failure:
1. Loads only `.env.production`; refuses to continue if `APP_URL` points at localhost.
2. Installs, typechecks, backs up the database (`infra/backup-db.sh`), applies migrations.
3. Builds the libraries and API, then builds the web app into `apps/web/.next-new`. **The live `.next` is untouched until this succeeds**, and the build is rejected if it contains `localhost:4000`.
4. Swaps the new build in and restarts pm2 from a clean environment (`env -i`), so only `.env.production` applies.
5. Checks the API, the web app, the public home page, `/v1/site-banner`, and that the GitHub sign-in redirect points at the real domain.
6. If any check fails it puts the previous web build back, restarts, and exits with an error (the failed build stays in `.next-failed` for inspection).

Rolling back later: `git checkout <previous commit>` then `bash infra/deploy.sh`. Restore data from a backup only if a migration damaged it.

## Admin console
`/admin` (roles `admin` and `super-admin`). Sections:

| Section | Purpose |
|---|---|
| Overview | Questions per day, latency, tokens, helpful / not helpful, unanswered questions, user totals |
| Users | Search, filter, view details; disable or enable (signs the user out at once), sign out everywhere; super-admin: change role, delete (type the email to confirm) |
| Conversations | Search all chats; full transcript with model, latency, tokens, tool calls and citations |
| Reports | Thumbs-down triage: resolve, dismiss or reopen with a note |
| Insights | Daily / weekly / monthly active users, question language mix (including Banglish), busiest hours, most-cited sources, repeated and unanswered questions |
| System | Uptime, memory, database sizes, retrieval index state, mail status, administrators, recent errors, warnings |
| Settings | Daily question limit, hourly voice limit, free-trial limits (per visitor and site-wide), close sign-ups, site-wide banner message. Super-admin only; applies immediately |
| Audit log | Every admin action, including each time an admin opens a user or a conversation |

Rules: a plain admin can read everything and disable normal users; only a super-admin can change roles, delete users or edit settings;
nobody can change or delete their own account; admins cannot be deleted from the console.
The privacy page should disclose that administrators can review conversations to improve answers.

Making someone a super-admin without the console (for example the first one), after they have signed in once:
```
set -a; . ./.env.production; set +a
psql "$DATABASE_URL" -c "update profile set role='super-admin' where user_id=(select id from \"user\" where email='person@example.com')"
```
Current super-admin: `mrj.cse15@gmail.com`.

## Operations
- **Backups:** `infra/backup-db.sh` writes a daily core dump (users, chats, messages, feedback, settings; no corpus) and a full dump on Sundays,
  verifies them against live row counts and keeps 14 days of core dumps and the last 4 full dumps in `~/backups/deen-db`.
  Schedule it yourself: `15 3 * * * /home/mahfuz/deen-assistant-v2/infra/backup-db.sh >> /home/mahfuz/backups/deen-db/backup.log 2>&1`.
  Copy the backups off the server; a backup on the same disk is not disaster recovery.
  Restore: `pg_restore --clean --if-exists -d "$DATABASE_URL" <file>.dump`.
- **Old system archive:** `~/backups/deen-v1-2026-11-13` holds the old MySQL dump, Agent Zero chats, memory and settings, and old nginx configs,
  with `SHA256SUMS`. It is the only copy of the old data; keep it safe. The old `deen-assistant-backend` MySQL database was left in place.
- **Logs:** `pm2 logs deen-v2-api`, `pm2 logs deen-v2-web` (rotated by pm2-logrotate). The admin System page shows recent API errors since the last restart.
- **Email:** password reset uses `SMTP_*`. Test the login without sending mail: create a nodemailer transport with the same settings and call `verify()`.
- **Win-back email (one time):** `cd apps/api && node --env-file=../../.env.production dist/winback-cli.js` is a dry run that prints how many people would be mailed. To send: add `--send --limit 50 --admin <your-user-id>`. It mails only real, active users who asked at least one question, one email every 2 seconds, and records each send in the audit log so nobody is mailed twice. Gmail allows about 500 emails a day.
- **Corpus:** re-run `ingest` and `embed` to refresh sources. The in-memory index reloads on API restart.
- **CI:** `.github/workflows/ci.yml` runs typecheck, tests, web build and `pnpm audit --prod --audit-level=high`.
- **Security:** no code-execution tool; CSP and security headers in `apps/web/next.config.mjs`; per-IP limits on auth and anonymous traffic,
  per-user daily limit on questions and hourly limit on voice. Better Auth reads the client IP from `x-forwarded-for` (set by nginx).

## Design and navigation
- Calm green palette defined as CSS variables in `apps/web/app/globals.css` (light and dark); rounded cards and buttons in `components/ui`.
- Navigation is the same for everyone: Chat, Quran, Tools, Hifz. Desktop uses the top bar (`components/main-nav.tsx`); phones use a bottom tab bar with a "More" sheet (`components/bottom-nav.tsx`). Items and labels live in `components/nav-items.ts` and `lib/i18n.tsx` (English, Bengali, Arabic). Profile, Admin, Saved, About and the rest are in the account menu (desktop) or "More" (phone).
- Visitors who are not signed in see extra sections below the chat (`components/landing.tsx`); they are hidden after sign-in.
- The footer is a normal page footer on desktop and is replaced by the tab bar on phones.

## Growth features (how they work)
- **Free trial:** `POST /v1/try/chat/stream`, no account, nothing stored. Settings `anon_daily_limit` (per visitor IP per day) and `anon_global_daily_limit`.
- **Saved answers (cache):** a repeated first question in the same language and madhhab is answered instantly from `answer_cache`. Never used for follow-ups, regenerate, or any answer that used a live tool (audio, dates, prayer times, prices, zakat, faraid). A thumbs-down deletes the cached answer; admins can remove entries under Settings. Turn off with setting `answer_cache_enabled`.
- **Reminders and email:** `apps/api/src/scheduler.ts` runs every minute inside the API process. Prayer and Hifz push notifications go to users who opted in and saved a place; the weekly email goes out Friday 09:00-12:00 Dhaka time to users with `email_digest` on, with a signed one-click unsubscribe link. Every send is claimed once in `sent_log`, so a restart or a second tick cannot send twice.
- **Public pages for search engines:** `/questions` and `/questions/<topic>` (topics in `apps/web/lib/topics.ts`; each page shows verbatim passages found by search, no generated text), `/quran/<surah>/<ayah>`, `/methodology`; all in the sitemap. `/s/<token>` shared conversations are `noindex`.
- **Share cards:** `/card/verse?ref=quran:2:153&lang=bn` renders a 1200x630 PNG with `sharp` (Pango shapes Bengali and Arabic; fonts are in `apps/web/assets/fonts`, SIL OFL).
- **First-party analytics:** `event` table (`/v1/events` from the browser, plus server-side trial events). The admin Insights tab shows the funnel and day-1/7/30 return rates. No third-party trackers.

## Troubleshooting
| Symptom | Cause and fix |
|---|---|
| Browser console shows requests to `localhost:4000` | Web was built without `.env.production`. Rebuild with it loaded and restart the web app |
| Social login returns 403, log says `Invalid origin` | API was started with the development `.env` (`APP_URL` / `API_URL` are localhost). Deploy with `infra/deploy.sh`, which restarts from a clean environment |
| `unauthorized` from `/v1/site-banner` or new routes | API still runs old `dist/`. Run `pnpm build`, then restart |
| After sign-in the page needs a reload | Should not happen: auth flows end with a full page load. Check the browser console for blocked requests |
| Answers are slow right after a restart | The retrieval index is loading (about 10 s). The System page shows when it is ready |
| Reset emails fail with `535` | Gmail rejected the SMTP password. Create a new app password and update `SMTP_PASS` |
| A user cannot sign in, message says "disabled" | An admin disabled the account. Enable it under Users |
| `ERR_BLOCKED_BY_CLIENT` for an ads script | Old AdSense script, now removed from the site. Hard refresh |
| Share card returns 500 | Check `pm2 logs deen-v2-web` for `card render failed`; fonts must exist in `apps/web/assets/fonts` on the server |
| API tests leave `@example.test` users | Delete them: `delete from "user" where email like '%@example.test'` |

## Features and API
Free trial for visitors without an account: `POST /v1/try/chat/stream` (same SSE events, single conversation sent by the page, nothing stored; limits per IP per day and site-wide are admin settings `anon_daily_limit` and `anon_global_daily_limit`, 0 turns it off).
Chat: `POST /v1/chat` and `POST /v1/chat/stream` (SSE events `status`, `delta`, `reset`, `done`, `error`), history under `/v1/chats`,
feedback under `/v1/messages/:id/feedback`. The answer language follows the question (Bengali, Arabic, English, and Banglish is answered in Bengali script).
The agent can play Quran audio, convert Hijri dates, give prayer times by place, build a Ramadan timetable, and calculate zakat and faraid.

Public / authenticated endpoints: `/v1/reciters`, `/v1/audio/surah/:n`, `/v1/audio/ayah/:s/:a`, `/v1/hijri`, `/v1/geocode`, `/v1/prayer`,
`/v1/ramadan`, `/v1/prices`, `/v1/zakat`, `/v1/daily-ayah`, `/v1/transcribe` (voice, signed-in), `/v1/site-banner` (public), profile at `/v1/me` (GET, PUT),
`DELETE /v1/me` (delete own account). Admin endpoints live under `/v1/admin/*`.

Audio comes from the islamic.network CDN: 152 reciters for whole surahs, 9 with verse-by-verse recordings (others fall back to Alafasy for single verses).
Voice: the browser records, `/v1/transcribe` sends it to Gemini, and the text is placed in the input box for review; it is never sent automatically.

## Design notes
- Scripture is **retrieved, never generated**. The model cites `[quran:2:255]` tokens; `verifyCitations` drops any reference that does not exist or was not retrieved this turn; the UI shows the verbatim text of each. Sources are collapsed by default.
- pgvector is not installed on the host Postgres, so about 40k English-passage embeddings (Gemini, 768-d) are stored as `real[]`, loaded into memory and ranked in-process, fused with Postgres full-text search by reciprocal rank fusion.
- Raw Banglish queries retrieve poorly (measured 2 of 8), so non-English questions use the model-driven search path; English questions search first (about 2x faster to first text).
- Regenerating an answer retires it (`superseded_at`) instead of deleting it, so feedback and usage survive.
- Runtime settings (limits, sign-up switch, banner) live in the `setting` table with a 10-second in-memory cache; admin actions go to `admin_audit`.
- Disabled accounts are blocked at session creation (all sign-in methods) and on every authenticated request.

## Known limits
- Hijri dates use the Umm al-Qura calendar. Bangladesh usually sights the moon a day or two later, so the Ramadan start can differ.
- Prayer times are calculated (regional method, Hanafi Asr for South Asia) and have not been compared with an official Bangladesh timetable.
- Faraid covers spouse, parents, sons and daughters only ('awl included). It is educational; the UI tells users to consult a scholar.
- Fatwa-level questions are answered with sources and a referral to a qualified scholar, not a ruling.
- The UI has been verified by automated tests and live API checks, not by a full manual browser review on every device.
- Recent-error history on the System page is in memory and resets on restart.
## Roadmap
What we are working on next — and great places to jump in:

- **Multi-provider LLM & embedding support:** Make `packages/ai` provider-agnostic (OpenAI, Anthropic, OpenRouter, local Ollama/vLLM alongside Gemini) with automatic fallback when a provider quota is depleted.
- **Stronger retrieval & corpus depth:** Add optional `pgvector` support, improve Bengali/Banglish/Arabic hybrid retrieval, expand hadith collections, and layer authentic tafsir sources.
- **Regional & scholarly accuracy:** Support moon-sighting / Hijri date offsets (e.g., official Bangladesh Islamic Foundation timetables) and expand Faraid edge cases (siblings, grandparents, *radd*) with scholar review.
- **Expanded evaluation suite (`packages/evals`):** Grow the multilingual Q&A, citation-verification, and fatwa-referral test sets so regressions are caught automatically in CI.
- **Offline PWA & UI polish:** Better offline caching for Quran reading and Hifz spaced repetition, plus cross-device accessibility and mobile UX improvements.

## Contributing
Contributions of all kinds are welcome — code, bug reports, eval datasets, translations, documentation, and UI/UX improvements.

1. **Find something to work on:** Check open [Issues](https://github.com/mrjthedifferent/deen-assistant/issues) or pick an item from the [Roadmap](#roadmap) above. For larger changes, open an issue first to discuss the approach.
2. **Fork and branch:** Fork the repo and create a feature branch from `master`.
3. **Run checks locally:**
   ```bash
   pnpm typecheck
   pnpm test
   pnpm --filter @deen/evals eval
   ```
4. **Open a Pull Request:** Keep PRs focused, explain the *why*, and include screenshots for UI changes.

**Core principle:** Scripture is **retrieved, never generated**. Any change touching `packages/ai` or `packages/corpus` must preserve strict citation verification (`verifyCitations`) and never fabricate Quran or Hadith references.

## License
Released under the [MIT License](LICENSE).
