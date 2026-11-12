# Deen Assistant v2

Cited Islamic Q&A in Bengali, English and Arabic: every answer shows the verbatim Quran/Hadith passages it is based on.
Also: Quran reader, prayer times, zakat and faraid calculators, Hifz spaced repetition, bookmarks, chat history, share cards.

| Path | What |
|---|---|
| `apps/web` | Next.js PWA (shadcn/ui, Tailwind 3): chat with sidebar and live streaming, server-rendered Quran pages, auth, admin |
| `apps/api` | Hono API: Better Auth (Google/GitHub/email, legacy bcrypt), SSE chat, feedback, admin stats, password reset |
| `packages/ai` | Gemini agent (retrieve-then-answer for English, tool-driven for other languages), hybrid retrieval, citation verifier, tools |
| `packages/db` | Drizzle schema + migrations (Postgres) |
| `packages/corpus` | Ingest Quran (ar/en/bn) + six hadith collections, and embed passages |
| `packages/legacy` | Idempotent importer from the old Laravel/Agent Zero system |
| `packages/evals` | 39-question retrieval set, Banglish agent checks, verifier and fatwa-referral checks |
| `infra` | nginx configs, cutover/rollback, pm2 ecosystem, `backup-db.sh`, Dockerfiles |

## Run
```
cp .env.example .env            # DATABASE_URL, GOOGLE_GENERATIVE_AI_API_KEY, BETTER_AUTH_SECRET (+ SMTP_*, OAuth ids)
pnpm install && pnpm build
pnpm --filter @deen/db migrate
pnpm --filter @deen/corpus ingest && pnpm --filter @deen/corpus embed     # embed is resumable
pnpm --filter @deen/api dev     # :4000      pnpm --filter @deen/web dev     # :3000
pnpm test                       # shared/ai/web always; API integration tests need DATABASE_URL + the corpus
pnpm --filter @deen/evals eval:agent   # retrieval recall + live agent checks (calls the LLM)
```
Production runs under pm2 (`pm2 startOrRestart infra/ecosystem.config.cjs`) behind nginx (`infra/cutover.sh`), single origin:
`/` web, `/v1/*` and `/api/auth/*` API. Secrets live in `.env.production` (mode 600, never committed).

## Operations
- **Backups:** `infra/backup-db.sh` (daily core dump, Sunday full dump, verified against live row counts, 14-day retention).
  Schedule: `15 3 * * * /home/mahfuz/deen-assistant-v2/infra/backup-db.sh >> /home/mahfuz/backups/deen-db/backup.log 2>&1`.
  Copy `~/backups/deen-db` off the server: a backup on the same disk is not disaster recovery.
- **Email:** password-reset mail uses `SMTP_*` in `.env.production`. Failures are logged as `reset email failed`.
- **Model:** `GEMINI_MODEL` (default `gemini-3.8-flash`), `GEMINI_THINKING` (default `low`), `AGENT_RETRIEVAL=auto|pre|tool`.
- **Admin:** users with role `admin`/`super-admin` get `/admin` (usage, latency, tokens, thumbs-down review queue).
- **CI:** typecheck, unit/UI tests, web build and `pnpm audit --prod --audit-level=high`.

## Design notes
- Scripture is **retrieved, never generated**. The model cites `[quran:2:255]` tokens; `verifyCitations` drops any ref that does not exist or was not retrieved this turn; the UI shows the verbatim text of each.
- pgvector is not installed on the host Postgres, so ~40k English-passage embeddings (Gemini, 768-d) are stored as `real[]`, loaded into memory (~190 MB) at start-up and ranked in-process, fused with Postgres full-text via RRF.
- Raw Banglish queries retrieve poorly (measured 2/8), so non-English questions use the model-driven search path; English questions search first (about 2x faster to first text, measured).
- Regenerating an answer retires it (`superseded_at`) instead of deleting it, so feedback and usage survive.
- Faraid covers spouse, parents, sons, daughters only ('awl included). Educational; the UI tells users to consult a scholar.
