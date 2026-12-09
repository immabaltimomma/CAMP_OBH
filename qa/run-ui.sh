#!/bin/bash
# Clean-room browser run for the Fantasy Jacket screens.
set -e
cd /home/claude/camp-obh
pkill -f "wrangler dev" 2>/dev/null || true
sleep 2
rm -rf .wrangler/state
for f in 0001_stage1 0004_trip 0005_fantasy 0006_fantasy_songs 0007_merit_badges; do
  npx wrangler d1 execute camp-obh --local --file="migrations/$f.sql" >/dev/null 2>&1
done
npx wrangler dev --port 8787 --local >/tmp/wdev.log 2>&1 &
for i in $(seq 1 40); do
  sleep 1
  curl -sf -o /dev/null http://127.0.0.1:8787/api/bootstrap && break
done
curl -s -X POST -H 'content-type: application/json' \
  -d '{"group_passcode":"campobh2027","admin_passcode":"officeonly","display_name":"Candace"}' \
  http://127.0.0.1:8787/api/setup >/dev/null
echo "clean db, server up, passcodes set"
node /home/claude/qa/fantasy-ui.mjs
