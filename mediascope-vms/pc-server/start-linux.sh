#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env from .env.example. Edit pc-server/.env with your DATABASE_URL and re-run."
  exit 1
fi

if [ ! -d node_modules ]; then
  npm install
fi

if command -v go2rtc >/dev/null 2>&1; then
  echo "Starting go2rtc streaming gateway..."
  go2rtc -config go2rtc.yaml &
  GO2RTC_PID=$!
  trap 'kill $GO2RTC_PID 2>/dev/null || true' EXIT
elif [ -x ./go2rtc ]; then
  echo "Starting local ./go2rtc streaming gateway..."
  ./go2rtc -config go2rtc.yaml &
  GO2RTC_PID=$!
  trap 'kill $GO2RTC_PID 2>/dev/null || true' EXIT
else
  echo "Info: go2rtc not found. Install go2rtc to enable live RTSP-to-browser streaming."
fi

echo "Starting MediaScope API server..."
exec npm start
