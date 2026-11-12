#!/usr/bin/env bash
# Restore the legacy site. Usage: bash infra/rollback.sh ~/backups/nginx-before-v2-<timestamp>
set -euo pipefail
BK="${1:?pass the nginx backup dir printed by cutover.sh}"
SA=/etc/nginx/sites-available
sudo cp "$BK/deen-assistant-main.conf" "$BK/deen-assistant-backend.conf" "$SA/"
sudo nginx -t
sudo systemctl reload nginx
docker update --restart=unless-stopped agent_zero >/dev/null || true
docker start agent_zero || true
pm2 restart deen_assistant || pm2 start deen_assistant
pm2 save
echo "Legacy site restored (v2 processes left running on :3000/:4000; stop with: pm2 stop deen-v2-api deen-v2-web)."
