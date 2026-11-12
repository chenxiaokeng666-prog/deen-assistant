#!/usr/bin/env bash
# Nightly backup of the Deen Assistant v2 database.
#  - daily: everything except the (re-creatable) `passage` corpus table
#  - Sundays: a full dump including the corpus
# Each dump is verified by comparing per-table row counts inside the archive with the live database.
# NOTE: backups on the same disk do not protect against losing the server. Copy ~/backups/deen-db offsite (rclone/rsync).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="${BACKUP_DIR:-$HOME/backups/deen-db}"
mkdir -p "$DEST"; chmod 700 "$DEST"; umask 077
url="$(grep -E '^DATABASE_URL=' "$ROOT/.env.production" | head -1 | cut -d= -f2-)"
[ -n "$url" ] || { echo "DATABASE_URL missing in .env.production" >&2; exit 1; }
stamp="$(date +%Y%m%d-%H%M)"
full=0; { [ "${FORCE_FULL:-0}" = 1 ] || [ "$(date +%u)" = 7 ]; } && full=1
file="$DEST/deen-$stamp$([ $full = 1 ] && echo -full || echo -core).dump"

if [ $full = 1 ]; then pg_dump -Fc --no-owner -f "$file.tmp" "$url"; else pg_dump -Fc --no-owner -T passage -f "$file.tmp" "$url"; fi
mv "$file.tmp" "$file"

# Verify: the archive must be readable and its per-table row counts must match the live database.
pg_restore --list "$file" >/dev/null
fail=0
for t in user account profile chat message feedback bookmark hifz_card legacy_agent_chat; do
  inarc=$(pg_restore --data-only -t "$t" -f - "$file" | awk -v t="$t" '$0 ~ "^COPY public\\.\"?"t"\"? " {c=1; next} c && /^\\\.$/ {c=0} c {n++} END {print n+0}')
  live=$(psql "$url" -Atc "select count(*) from \"$t\"")
  # allow a small drift: rows written while the dump ran
  if [ "$inarc" -gt "$live" ] || [ $((live - inarc)) -gt 5 ]; then echo "VERIFY FAILED $t: archive=$inarc live=$live" >&2; fail=1; fi
  printf '%s=%s ' "$t" "$inarc"
done; echo
[ $fail = 0 ] || { echo "backup verification failed: $file" >&2; exit 2; }

# Retention: 14 days of core dumps, last 4 full dumps
find "$DEST" -name 'deen-*-core.dump' -mtime +14 -delete
{ ls -1t "$DEST"/deen-*-full.dump 2>/dev/null || true; } | tail -n +5 | xargs -r rm -f
echo "$(date -Is) OK $(basename "$file") $(du -h "$file" | cut -f1)"
