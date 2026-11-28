#!/usr/bin/env bash
# Backup demo video (macOS) — a fallback for a flaky live demo or no network at the venue.
# Starts the report server + Vite, opens the dashboard with the guided demo auto-running,
# and screen-records it to demo-backup.mov. Then opens the optical backbone page.
#
# Usage:  bash scripts/record-demo.sh [seconds]      (default 40)
# Stop early: Ctrl-C. Output: demo-backup.mov in the repo root.
set -euo pipefail
cd "$(dirname "$0")/.."
DUR="${1:-40}"
OUT="demo-backup.mov"

echo "Starting report server (:8787) and Vite…"
PORT=8787 node server/index.js >/tmp/inv-rec-server.log 2>&1 &
SRV=$!
npm run dev >/tmp/inv-rec-vite.log 2>&1 &
VITE=$!
trap 'kill $SRV $VITE 2>/dev/null || true' EXIT
sleep 6
URL=$(grep -oE "http://localhost:[0-9]+" /tmp/inv-rec-vite.log | head -1)
URL="${URL:-http://localhost:5173}"
echo "Dashboard: $URL/?autodemo=1"

open "$URL/?autodemo=1"
sleep 2
echo "Recording ${DUR}s to $OUT … (needs Screen Recording permission for your terminal)"
# macOS 13+: -V records video for N seconds; -x silences the capture sound.
screencapture -V "$DUR" -x "$OUT" || {
  echo "screencapture video failed. Record manually: QuickTime > File > New Screen Recording, then open $URL/?autodemo=1"; exit 1; }

echo "Saved $OUT"
open "$URL/optical.html?jam=1"   # last tour step, opened here because the auto-run stops before it
