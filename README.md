# Deen Assistant v2

Greenfield TypeScript monorepo: cited Islamic Q&A (Bengali / Arabic / English), Quran reader, prayer times, zakat and faraid calculators, Hifz spaced repetition, bookmarks. Runs beside the legacy system; nothing here touches it.

| Path | What |
|---|---|
| `apps/web` | Next.js PWA (i18n + RTL, offline surah cache, installable) |
| `apps/api` | Hono API: Better Auth, chat, search, utilities, Hifz, dhikr |
| `packages/ai` | Agent (Gemini via AI SDK), hybrid retrieval, citation verifier, prayer/Hijri/zakat/faraid tools |
| `packages/db` | Drizzle schema + migrations (Postgres) |
| `packages/corpus` | Ingest Quran (ar/en/bn) + Bukhari/Muslim, and embed passages |
| `packages/evals` | Golden-set retrieval recall, verifier and (optional) agent checks |
| `infra` | Dockerfiles, prod compose, Caddyfile, dev Postgres compose |

## Run
```
cp .env.example .env            # fill DATABASE_URL, GOOGLE_GENERATIVE_AI_API_KEY, BETTER_AUTH_SECRET
pnpm install && pnpm build
pnpm --filter @deen/db migrate
pnpm --filter @deen/corpus ingest && pnpm --filter @deen/corpus embed   # embed is resumable
pnpm --filter @deen/api dev     # :4000
pnpm --filter @deen/web dev     # :3000
pnpm test                       # needs DATABASE_URL in the environment
pnpm --filter @deen/evals eval  # add :agent to also call the LLM
```

## Design notes
- Scripture is **retrieved, never generated**. The model cites `[quran:2:255]` tokens; `verifyCitations` drops any ref that doesn't exist or wasn't returned by a tool this turn, and the UI shows verbatim text for each.
- pgvector is not installed on the host Postgres, so English-passage embeddings (Gemini, 768-d) are stored as `real[]`, loaded into memory and ranked in-process, then fused with Postgres full-text via RRF. Swap to pgvector if the corpus grows.
- Faraid covers spouse, parents, sons, daughters only (with 'awl). Educational; the UI and agent tell users to consult a scholar.
- Hadith grades come from the source data (first available grade); they are displayed, not computed.
