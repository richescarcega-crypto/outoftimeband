# Publishing from GitHub: one-time setup (bandleader)

Approved by the bandleader on Dec 10. Afterwards, `.github/workflows/publish-live.yml` publishes the tested app without the PC:

- **App updates** go out automatically when a publish request is pushed to the development branch.
- **Database rules changes** wait for the bandleader's **Approve** on GitHub, which works from the phone.

Everything here is free and the project stays on the Spark plan.

## 1. GitHub environments (Settings → Environments)

**`live-rules`** (create it with **New environment**):
- **Required reviewers:** tick it and add yourself. Leave "Prevent self-review" off.
- **Deployment branches and tags:** choose *Selected branches and tags*, then add `claude/peaceful-maxwell-hw7kjr`.

**`live-app`** (GitHub already made it when the dry run ran, so open it):
- **Deployment branches and tags:** the same single branch.
- **Environment secrets:** add each one with **Add environment secret**. Copy each value from the file on the PC; open the file with Notepad.

  | Secret | Where the value is |
  |---|---|
  | `OOT_YOUTUBE_KEY` | `production\youtube.json`, the `searchKey` value (no quotes) |
  | `OOT_LYRICS_URL` | `production\lyrics.json`, the `helperUrl` value |

  The PC has no `bpm.json` or `oot-band.json` (Dec 10), so the live app has never used them. Add `OOT_BPM_KEY` or `OOT_BAND_IDS` only if those are ever set up.

## 2. The keyless Google sign-in for rules (Cloud Shell)

Open https://console.cloud.google.com/, choose project **outoftimeband-27c19**, then open **Cloud Shell** (the `>_` icon, top right). Paste this whole block.

It creates a sign-in that only GitHub jobs in this repository's `live-rules` environment, on the development branch, can use. Its account can deploy **rules** (and read index settings). It cannot read or change band data, and no key file is created.

```bash
set -euo pipefail
PROJECT_ID="outoftimeband-27c19"
REPO="richescarcega-crypto/outoftimeband"
BRANCH_REF="refs/heads/claude/peaceful-maxwell-hw7kjr"
POOL_ID="github-actions"
PROVIDER_ID="outoftimeband-live-rules"
SA_ID="github-live-rules"
SA="${SA_ID}@${PROJECT_ID}.iam.gserviceaccount.com"
gcloud config set project "$PROJECT_ID"
PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"
gcloud services enable iamcredentials.googleapis.com sts.googleapis.com --project "$PROJECT_ID"
gcloud iam service-accounts describe "$SA" >/dev/null 2>&1 || \
  gcloud iam service-accounts create "$SA_ID" --display-name "GitHub: deploy live rules (approved runs only)"
for ROLE in roles/firebaserules.admin roles/datastore.indexAdmin roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" --member "serviceAccount:$SA" --role "$ROLE" --condition=None --quiet >/dev/null
done
gcloud iam workload-identity-pools describe "$POOL_ID" --location global >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools create "$POOL_ID" --location global --display-name "GitHub Actions"
gcloud iam workload-identity-pools providers describe "$PROVIDER_ID" --location global --workload-identity-pool "$POOL_ID" >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools providers create-oidc "$PROVIDER_ID" --location global --workload-identity-pool "$POOL_ID" \
    --display-name "Out of Time live rules" --issuer-uri "https://token.actions.githubusercontent.com" \
    --attribute-mapping "google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref,attribute.environment=assertion.environment" \
    --attribute-condition "assertion.repository=='$REPO' && assertion.ref=='$BRANCH_REF' && assertion.environment=='live-rules'"
gcloud iam service-accounts add-iam-policy-binding "$SA" --role roles/iam.workloadIdentityUser --quiet \
  --member "principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL_ID}/attribute.environment/live-rules" >/dev/null
echo; echo "LIVE_RULES_SERVICE_ACCOUNT=$SA"
echo -n "LIVE_WORKLOAD_IDENTITY_PROVIDER="
gcloud iam workload-identity-pools providers describe "$PROVIDER_ID" --location global --workload-identity-pool "$POOL_ID" --format='value(name)'
```

The last two lines it prints are the two values for the next step. They are not secret.

## 3. Back in GitHub: the two variables (environment `live-rules`)

**Settings → Environments → live-rules → Environment variables → Add variable**:
- `LIVE_RULES_SERVICE_ACCOUNT`
- `LIVE_WORKLOAD_IDENTITY_PROVIDER`

Use the values Cloud Shell printed.

## How it works afterwards

**Publishing.** Claude pushes `production/publish-request.json` with `{ "sha": "<green commit>", "action": "publish" }`. Use `dry-run` to rehearse it and `rollback` to undo the last publish. The workflow then:
1. Checks which rules are live.
2. If the rules changed, waits for your **Approve** and deploys them.
3. Publishes the app with `production/publish-live.mjs`, which runs the same checks as on the PC: all 10 checks green, the leak check, and one commit to `main`.

**Turning it off.** Either option works:
- Delete the `live-app` environment's secrets, or set its deployment branch to one that doesn't exist.
- In Google Cloud: IAM → Workload Identity Federation → pool `github-actions` → provider `outoftimeband-live-rules` → Disable.

The PC route (`production/PUBLISH.md`) still works as a backup.
