#!/usr/bin/env bash
# Proves which commit the live assistant worker is answering from, and that it answers only the live page.
#   bash production/check-assist-build.sh <address> <short commit> <that commit's worker.mjs>
# Sends an empty request with no sign-in: the worker refuses it (401; 403 for any other page) before it reads a word, and
# names its commit in the X-Build header. Tries for a minute (a new version takes a moment to reach every Cloudflare
# location) and wants three right answers in a row. Fails unless all of that is so. Nothing private is sent.
# A commit from before X-Build (going back to an older worker) names none: then no answer may carry the header.
set -u
url="${1%/}"; build="$2"; tries="${TRIES:-13}"; wait="${WAIT:-5}"
[[ "$build" =~ ^[0-9a-f]{7,40}$ ]] || { echo "::error::Not a commit: $build"; exit 1; }
[ -f "$3" ] || { echo "::error::No worker file: $3"; exit 1; }
grep -q "X-Build" "$3" && want="$build" || want=""
head="$(mktemp)"; good=0; live=""; stg=""; got=""
ask() { curl -s -m 10 -o /dev/null -D "$head" -w '%{http_code}' -X POST -H "Origin: $1" -H 'Content-Type: application/json' --data '{}' "$url/assist" || true; }
for ((i = 1; i <= tries; i++)); do
  live="$(ask https://richescarcega-crypto.github.io)"
  got="$(tr -d '\r' < "$head" | sed -n 's/^[Xx]-[Bb]uild: *//p' | tail -1)"
  stg="$(ask https://oot-staging.web.app)"
  if [ "$live" = 401 ] && [ "$stg" = 403 ] && [ "$got" = "$want" ]; then good=$((good + 1)); else good=0; fi
  echo "Try $i: live page $live, staging page $stg, commit ${got:-none named}"
  [ "$good" -ge 3 ] && break
  [ "$i" -lt "$tries" ] && sleep "$wait"
done
rm -f "$head"
if [ "$good" -ge 3 ]; then
  echo "Ready: $url answers from ${want:-an older commit that names none (as expected for $build)}, only to the live page, and asks for a sign-in."
  echo "If the app isn't using it yet: set the live-app variable LIVE_ASSIST_URL to $url, then publish."
else
  echo "::error::$url isn't answering as $build after $tries tries (last: live page $live, want 401; staging page $stg, want 403; commit ${got:-none named}, want ${want:-none named}). The new worker may be deployed but not live: don't publish the app."
  exit 1
fi
