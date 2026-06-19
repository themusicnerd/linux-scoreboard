#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/linux-scoreboard}"
DATA_DIR="${SCOREBOARD_DATA_DIR:-/var/lib/linux-scoreboard}"
APP_USER="${APP_USER:-scoreboard}"

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run as root: sudo scripts/install-ubuntu.sh"
  exit 1
fi

if ! id "${APP_USER}" >/dev/null 2>&1; then
  useradd --system --create-home --shell /usr/sbin/nologin "${APP_USER}"
fi

mkdir -p "${APP_DIR}" "${DATA_DIR}"
rsync -a --delete \
  --exclude ".git" \
  --exclude "node_modules" \
  --exclude "data/state.json" \
  --exclude "data/logos/*" \
  ./ "${APP_DIR}/"

chown -R "${APP_USER}:${APP_USER}" "${APP_DIR}" "${DATA_DIR}"

cd "${APP_DIR}"
npm ci --omit=dev

install -m 0644 deploy/systemd/linux-scoreboard.service /etc/systemd/system/linux-scoreboard.service
systemctl daemon-reload
systemctl enable --now linux-scoreboard.service

echo "Linux Scoreboard service installed."
echo "HDMI output: http://localhost:3000/scoreboard"
echo "Control page: http://DEVICE-IP:3000/scoreboard/control"
