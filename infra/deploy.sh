#!/usr/bin/env bash
# Safe deploy for the VPS. Usage: bash infra/deploy.sh [--pull] [--test] [--no-migrate]
#
# What it guarantees (each one is a mistake that took the live site down before):
#   1. Builds with ONLY .env.production loaded, so NEXT_PUBLIC_API_URL is right and no development URLs leak in.
#   2. The web app is built into a separate folder and swapped in only if the build succeeded. A failed build never touches the live site.
#   3. pm2 is restarted from a clean environment, so only .env.production applies (never the development .env).
#   4. After restarting it checks the live site, and puts the previous web build back if the checks fail.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$(pwd); WEB=apps/web
PULL=0; TEST=0; MIGRATE=1
for a in "$@"; do case "$a" in --pull) PULL=1;; --test) TEST=1;; --no-migrate) MIGRATE=0;; *) echo "unknown option $a"; exit 2;; esac; done
say() { printf '\n== %s\n' "$*"; }
die() { printf '\nDEPLOY STOPPED: %s\n' "$*" >&2; exit 1; }

[ -f .env.production ] || die ".env.production is missing"
set -a; . ./.env.production; set +a   # only this file: never .env
[ -n "${APP_URL:-}" ] && [ -n "${DATABASE_URL:-}" ] || die "APP_URL and DATABASE_URL must be set in .env.production"
case "$APP_URL" in *localhost*) die "APP_URL in .env.production points at localhost";; esac
[ -z "${NEXT_PUBLIC_API_URL:-}" ] || echo "note: NEXT_PUBLIC_API_URL is '$NEXT_PUBLIC_API_URL' (empty means same origin, which is normal)"

if [ $PULL = 1 ]; then say "git pull"; git pull --ff-only; fi

say "install dependencies"; pnpm install --frozen-lockfile
say "typecheck"; pnpm typecheck
if [ $TEST = 1 ]; then say "tests"; ( set -a; . ./.env; set +a; pnpm test ); fi

if [ $MIGRATE = 1 ]; then
  say "database backup, then migrations"
  bash infra/backup-db.sh || die "backup failed, not migrating"
  pnpm --filter @deen/db migrate
fi

say "build libraries and API"
pnpm --filter @deen/shared --filter @deen/db --filter @deen/ai build
pnpm --filter @deen/api build

say "build web into a separate folder (live site untouched)"
rm -rf "$WEB/.next-new"
( cd "$WEB" && NEXT_DIST_DIR=.next-new pnpm exec next build ) || die "web build failed; the live site was not touched"
# Next rewrites tsconfig.json when building into a custom folder; keep the committed version
git checkout -- "$WEB/tsconfig.json" 2>/dev/null || true
[ -f "$WEB/.next-new/BUILD_ID" ] || die "web build produced no BUILD_ID"
if grep -rl 'localhost:4000' "$WEB/.next-new/static" >/dev/null 2>&1; then die "build contains localhost:4000 (wrong NEXT_PUBLIC_API_URL); not deploying"; fi

say "swap in the new web build"
rm -rf "$WEB/.next-prev"
[ -d "$WEB/.next" ] && mv "$WEB/.next" "$WEB/.next-prev"
mv "$WEB/.next-new" "$WEB/.next"

restart() { env -i HOME="$HOME" PATH="$PATH" bash -c "cd '$ROOT' && pm2 startOrRestart infra/ecosystem.config.cjs >/dev/null && pm2 save >/dev/null"; }
say "restart from a clean environment"; restart

wait_for() { local url=$1 i; for i in $(seq 1 40); do [ "$(curl -s -o /dev/null -w '%{http_code}' -m 3 "$url" || true)" = "200" ] && return 0; sleep 2; done; return 1; }
check() {
  wait_for http://127.0.0.1:4000/health || { echo "API did not come up"; return 1; }
  wait_for http://127.0.0.1:3000/ || { echo "web did not come up"; return 1; }
  [ "$(curl -s -o /dev/null -w '%{http_code}' -m 10 "$APP_URL/")" = "200" ] || { echo "public home is not 200"; return 1; }
  curl -s -m 10 "$APP_URL/v1/site-banner" | grep -q '"message"' || { echo "site-banner endpoint failed"; return 1; }
  local red; red=$(curl -s -m 10 -X POST "$APP_URL/api/auth/sign-in/social" -H 'content-type: application/json' -H "origin: $APP_URL" -d '{"provider":"github","callbackURL":"/"}' | grep -o 'redirect_uri=[^&]*' || true)
  case "$red" in *localhost*) echo "OAuth redirect points at localhost: $red"; return 1;; esac
  return 0
}
say "post-deploy checks"
if check; then
  rm -rf "$WEB/.next-prev"
  say "DEPLOY OK"
else
  say "CHECKS FAILED: restoring the previous web build"
  if [ -d "$WEB/.next-prev" ]; then rm -rf "$WEB/.next-failed"; mv "$WEB/.next" "$WEB/.next-failed"; mv "$WEB/.next-prev" "$WEB/.next"; restart; wait_for "$APP_URL/" && echo "previous web build restored and healthy" || echo "STILL UNHEALTHY: check pm2 logs"; fi
  die "the new version failed its checks (kept in $WEB/.next-failed for inspection)"
fi
