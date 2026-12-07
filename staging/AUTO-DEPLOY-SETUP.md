# Automatic staging deployment — one-time setup

After this setup, every push to `claude/peaceful-maxwell-hw7kjr` runs the complete test suite. GitHub deploys to `https://oot-staging.web.app/` only when every test passes. No recurring desktop, PowerShell or Firebase login is required.

The workflow is disabled until the GitHub repository variable `STAGING_AUTO_DEPLOY` is changed to `true`.

## Safety boundaries

- Deployment job runs only after the `test` job succeeds.
- Deployment job runs only from `refs/heads/claude/peaceful-maxwell-hw7kjr`.
- The workflow, generated Firebase configuration and CLI command must all name project `oot-staging`.
- It deploys only Hosting, Firestore rules and Firestore indexes. It never deploys Functions or the live project `outoftimeband-27c19`.
- Google issues a short-lived credential to the workflow. No permanent Google service-account key is stored in GitHub.
- The final step downloads staging and checks that its `oot-build` tag equals the tested commit.

## Part 1 — create the Google–GitHub trust

Do this in a browser. Open [Google Cloud Console](https://console.cloud.google.com/), select project **oot-staging**, and click the **Activate Cloud Shell** terminal icon.

Paste this entire block into Cloud Shell. It is locked to this repository and staging branch.

```bash
set -euo pipefail

PROJECT_ID="oot-staging"
REPO="richescarcega-crypto/outoftimeband"
BRANCH_REF="refs/heads/claude/peaceful-maxwell-hw7kjr"
POOL_ID="github-actions"
PROVIDER_ID="outoftimeband-staging"
SERVICE_ACCOUNT_ID="github-staging-deployer"
SERVICE_ACCOUNT="${SERVICE_ACCOUNT_ID}@${PROJECT_ID}.iam.gserviceaccount.com"

gcloud config set project "$PROJECT_ID"
PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"

gcloud services enable \
  iamcredentials.googleapis.com \
  sts.googleapis.com \
  firebase.googleapis.com \
  firebasehosting.googleapis.com \
  firebaserules.googleapis.com \
  firestore.googleapis.com \
  serviceusage.googleapis.com \
  --project "$PROJECT_ID"

if ! gcloud iam service-accounts describe "$SERVICE_ACCOUNT" --project "$PROJECT_ID" >/dev/null 2>&1; then
  gcloud iam service-accounts create "$SERVICE_ACCOUNT_ID" \
    --project "$PROJECT_ID" \
    --display-name "GitHub staging deployer"
fi

for ROLE in \
  roles/firebasehosting.admin \
  roles/firebaserules.admin \
  roles/datastore.indexAdmin \
  roles/serviceusage.apiKeysViewer \
  roles/serviceusage.serviceUsageConsumer
do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member "serviceAccount:$SERVICE_ACCOUNT" \
    --role "$ROLE" \
    --condition=None \
    --quiet
done

if ! gcloud iam workload-identity-pools describe "$POOL_ID" \
  --project "$PROJECT_ID" --location global >/dev/null 2>&1; then
  gcloud iam workload-identity-pools create "$POOL_ID" \
    --project "$PROJECT_ID" \
    --location global \
    --display-name "GitHub Actions"
fi

if ! gcloud iam workload-identity-pools providers describe "$PROVIDER_ID" \
  --project "$PROJECT_ID" --location global \
  --workload-identity-pool "$POOL_ID" >/dev/null 2>&1; then
  gcloud iam workload-identity-pools providers create-oidc "$PROVIDER_ID" \
    --project "$PROJECT_ID" \
    --location global \
    --workload-identity-pool "$POOL_ID" \
    --display-name "Out of Time staging branch" \
    --issuer-uri "https://token.actions.githubusercontent.com" \
    --attribute-mapping "google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref" \
    --attribute-condition "assertion.repository=='$REPO' && assertion.ref=='$BRANCH_REF'"
fi

gcloud iam service-accounts add-iam-policy-binding "$SERVICE_ACCOUNT" \
  --project "$PROJECT_ID" \
  --role roles/iam.workloadIdentityUser \
  --member "principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL_ID}/attribute.repository/${REPO}" \
  --quiet

echo
echo "GCP_SERVICE_ACCOUNT=$SERVICE_ACCOUNT"
echo -n "GCP_WORKLOAD_IDENTITY_PROVIDER="
gcloud iam workload-identity-pools providers describe "$PROVIDER_ID" \
  --project "$PROJECT_ID" \
  --location global \
  --workload-identity-pool "$POOL_ID" \
  --format='value(name)'
```

Keep the final two printed values open for Part 2. IAM changes can take up to five minutes to propagate.

## Part 2 — create the protected GitHub staging environment

1. Open `https://github.com/richescarcega-crypto/outoftimeband/settings/environments`.
2. Select **New environment**, name it exactly **staging**, and select **Configure environment**.
3. Under **Deployment branches and tags**, choose **Selected branches and tags**, add `claude/peaceful-maxwell-hw7kjr`, and save the rule.
4. Under **Environment variables**, add:

   | Name | Value |
   |---|---|
   | `GCP_SERVICE_ACCOUNT` | The service-account email printed by Cloud Shell |
   | `GCP_WORKLOAD_IDENTITY_PROVIDER` | The full provider name printed by Cloud Shell; it begins `projects/` |
   | `STAGING_OOT_BAND_ID` | Optional: the existing staging Out of Time band ID; omit if unknown |

5. Under **Environment secrets**, add `STAGING_FIREBASE_WEB_CONFIG`. Its value is the complete JSON object from the existing desktop file `staging/firebase-web-config.json`. If that file is unavailable, open Firebase Console → **Project settings** → **General** → **Your apps** → the staging web app → **SDK setup and configuration** → **Config**, and copy the object as valid JSON. It must contain at least `apiKey`, `authDomain`, `projectId` equal to `oot-staging`, and `appId`.
6. Optional but recommended: add environment secret `STAGING_YOUTUBE_SEARCH_KEY` with the staging-only YouTube Data API key. Do not include quotes or JSON—only the key. Its website restriction must include `https://oot-staging.web.app/*`, and its API restriction must be **YouTube Data API v3**.
7. Open the repository's **Settings → Secrets and variables → Actions → Variables** page. Add the repository variable `STAGING_AUTO_DEPLOY` with value `false`. This switch must be a repository variable because GitHub evaluates the deploy job's `if` condition before it sends the job to the protected environment.
8. After every value above has been checked, change the repository variable `STAGING_AUTO_DEPLOY` from `false` to `true`.

Do not paste either secret into chat, a commit, an issue or a workflow log.

## Part 3 — make the first automatic deployment

The workflow file must first be committed and pushed to `claude/peaceful-maxwell-hw7kjr`. That push automatically starts the full test suite and deploys if it passes.

If the setup is completed after that push:

1. Open `https://github.com/richescarcega-crypto/outoftimeband/actions/workflows/staging-checks.yml`.
2. Select **Run workflow**.
3. Select branch `claude/peaceful-maxwell-hw7kjr`.
4. Select **Run workflow** again.

The workflow runs every test first, then deploys. A successful run ends with **Verify staging serves this commit**. Open `https://oot-staging.web.app/` and confirm the orange ribbon shows the same seven-character commit printed by the workflow.

## Routine use after setup

Nothing is run on the desktop. Each new branch commit follows this order:

1. Full automated tests.
2. No deployment if any test fails.
3. Build the staging-only site.
4. Obtain a short-lived Google credential restricted to this repository and branch.
5. Deploy Hosting, Firestore rules and indexes to `oot-staging`.
6. Verify the public staging page serves the tested commit.

To pause automatic deployment without changing code, set the repository variable `STAGING_AUTO_DEPLOY` to `false`. Tests continue to run, but the deploy job is skipped.

## Recovery and credential removal

- Hosting rollback: Firebase Console → **Hosting** → release history → choose the previous release → **Rollback**. Firestore rules and indexes are not rolled back by a Hosting rollback; correct them in the repository and run the workflow again.
- Disable GitHub deployment immediately: set `STAGING_AUTO_DEPLOY=false`.
- Remove GitHub access completely: Google Cloud Console → **IAM & Admin** → **Workload Identity Federation** → pool `github-actions` → provider `outoftimeband-staging` → disable or delete it.
- Remove the deploy identity completely: Google Cloud Console → **IAM & Admin** → **Service Accounts** → `github-staging-deployer` → delete.
