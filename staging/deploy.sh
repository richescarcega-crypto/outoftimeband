#!/usr/bin/env bash
# Deploys the STAGING copy (Hosting + Firestore rules + index) to the staging project only.
# Needs: staging/firebase-web-config.json, and a Firebase login that can deploy to that project.
# Never deploys functions (staging stays on the free Spark plan) and never the live project.
set -euo pipefail
cd "$(dirname "$0")"
node build-staging.mjs
PROJECT=$(node -e "console.log(require('./firebase-web-config.json').projectId)")
case "$PROJECT" in
  outoftimeband-27c19*|"") echo "refusing to deploy: '$PROJECT' is not a staging project" >&2; exit 1 ;;
esac
FIREBASE="../workspace-proof/node_modules/.bin/firebase"
"$FIREBASE" deploy --project "$PROJECT" --config firebase.json --only hosting,firestore:rules,firestore:indexes --non-interactive
echo "Staging: https://$PROJECT.web.app"
