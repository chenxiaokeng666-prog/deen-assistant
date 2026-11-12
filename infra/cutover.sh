#!/usr/bin/env bash
# Switch deenassistant.com from the legacy stack to Deen Assistant v2.
# Run as your normal user: it calls sudo only for the nginx steps and prompts once for your password.
# Safe by design: backs up the current nginx files, validates with `nginx -t`, smoke-tests, and auto-restores on any failure.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SA=/etc/nginx/sites-available
BK="$HOME/backups/nginx-before-v2-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BK"; chmod 700 "$BK"

echo "1/6 preflight: v2 must be healthy"
curl -fsS -m 5 http://127.0.0.1:4000/health >/dev/null
curl -fsS -m 5 -o /dev/null http://127.0.0.1:3000/
sudo -v

restore() {
  echo "!! restoring previous nginx config"
  sudo cp "$BK/deen-assistant-main.conf" "$BK/deen-assistant-backend.conf" "$SA/"
  sudo nginx -t && sudo systemctl reload nginx
}

echo "2/6 backing up current nginx config -> $BK"
sudo cp "$SA/deen-assistant-main.conf" "$SA/deen-assistant-backend.conf" "$BK/"
[ -f /etc/nginx/deen-v2-proxy.conf ] && sudo cp /etc/nginx/deen-v2-proxy.conf "$BK/" || true

echo "3/6 installing v2 config"
sudo install -m 644 "$HERE/nginx/deen-v2-proxy.conf" /etc/nginx/deen-v2-proxy.conf
sudo install -m 644 "$HERE/nginx/deen-assistant-main.conf" "$SA/deen-assistant-main.conf"
sudo install -m 644 "$HERE/nginx/deen-assistant-backend.conf" "$SA/deen-assistant-backend.conf"

echo "4/6 validating + reloading nginx"
if ! sudo nginx -t; then restore; echo "nginx -t failed; nothing changed"; exit 1; fi
sudo systemctl reload nginx
sleep 2

echo "5/6 smoke test through nginx/TLS (nginx reload is asynchronous, so each check retries for up to 20s)"
# probe <label> <host> <path> <curl -w format> <expected glob>
probe() {
  local label="$1" host="$2" path="$3" fmt="$4" want="$5" out="" i
  for i in $(seq 1 20); do
    out=$(curl -s -m 10 --resolve "$host:443:127.0.0.1" -o /dev/null -w "$fmt" "https://$host$path" || true)
    if [[ "$out" == $want ]]; then echo "  OK   $label -> $out"; return 0; fi
    sleep 1
  done
  echo "  FAIL $label -> got '$out', wanted '$want'"; return 1
}
ok=1
probe "web /"              deenassistant.com         /                              '%{http_code} %{content_type}' '200 text/html*'        || ok=0
probe "api /v1/hijri"      deenassistant.com         /v1/hijri                      '%{http_code} %{content_type}' '200 application/json*' || ok=0
probe "api /api/auth/ok"   deenassistant.com         /api/auth/ok                   '%{http_code} %{content_type}' '200 application/json*' || ok=0
probe "google callback"    deenassistant.com         /api/v1/auth/google/callback   '%{http_code}'                 '302'                   || ok=0
probe "backend redirect"   backend.deenassistant.com /                              '%{http_code}'                 '301'                   || ok=0
if [ "$ok" != 1 ]; then restore; echo "smoke test failed; restored previous config"; exit 1; fi

echo "6/6 disconnecting the legacy apps (kept on disk, just stopped)"
pm2 stop deen_assistant || true
docker update --restart=no agent_zero >/dev/null || true
docker stop agent_zero || true
pm2 save
echo "DONE. deenassistant.com now serves Deen Assistant v2. Rollback: bash $HERE/rollback.sh $BK"
