#!/usr/bin/env bash
# One-time setup for the GitHub "Deploy" workflow (.github/workflows/deploy.yml). Run once in Cloud Shell as an owner
# of project mashbak-514315, from a clone of github.com/mosti13-afk/mashbak_org:
#   bash deploy/setup-github-deploy.sh
# It creates a deployer service account with only the roles deploy/deploy.sh production needs, lets GitHub Actions act
# as it without any stored key (Workload Identity Federation), and saves the two names as repository variables.
# Google trusts only: this repository (by its id, which survives renames), branch main, the deploy.yml workflow file
# and the production environment. Safe to run again: it also updates the trust condition.
set -euo pipefail

PROJECT="mashbak-514315"   # D43: Mashbak's own project; never the old shared one
REGION="europe-west1"
REPO="mosti13-afk/mashbak_org"
POOL="github"
PROVIDER="github-mashbak-org"
DEPLOYER="mashbak-deployer"
RUN_SA="mashbak-run-prod@$PROJECT.iam.gserviceaccount.com"
DEPLOY_SA="$DEPLOYER@$PROJECT.iam.gserviceaccount.com"

gcloud projects describe "$PROJECT" >/dev/null 2>&1 || { echo "You cannot open $PROJECT: sign in as an owner (or ask Mohammad to run this)." >&2; exit 1; }
PROJECT_NUMBER="$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')"
# gcloud builds submit (cloudbuild.yaml) runs as the project's default Cloud Build account.
BUILD_SA="$(gcloud builds get-default-service-account --project "$PROJECT" --region "$REGION" --format='value(serviceAccountEmail)' 2>/dev/null | sed 's#.*/##')"
BUILD_SA="${BUILD_SA:-$PROJECT_NUMBER-compute@developer.gserviceaccount.com}"

(gh auth status >/dev/null 2>&1 || gh auth login -h github.com -p https -w)
REPO_ID="$(gh api "repos/$REPO" --jq .id)"

gcloud services enable iamcredentials.googleapis.com sts.googleapis.com cloudresourcemanager.googleapis.com --project "$PROJECT"

echo "==> deployer service account"
gcloud iam service-accounts describe "$DEPLOY_SA" --project "$PROJECT" >/dev/null 2>&1 || {
  gcloud iam service-accounts create "$DEPLOYER" --project "$PROJECT" --display-name "GitHub deploy (mashbak.org)"
  sleep 20 # a new account takes a moment before policies accept it
}

# Build (Cloud Build), migrate job and service (Cloud Run), project number (browser), build logs, secret names only
# (deploy.sh checks which secrets exist; it never reads a value in production).
for role in roles/run.admin roles/cloudbuild.builds.editor roles/serviceusage.serviceUsageConsumer \
            roles/browser roles/logging.viewer roles/secretmanager.viewer; do
  gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$DEPLOY_SA" --role "$role" --condition None -q >/dev/null
done
# Source upload bucket of gcloud builds submit (created by earlier hand deploys; created here if missing).
if ! gcloud storage buckets describe "gs://${PROJECT}_cloudbuild" >/dev/null 2>&1; then
  gcloud storage buckets create "gs://${PROJECT}_cloudbuild" --project "$PROJECT" --location US --uniform-bucket-level-access
fi
gcloud storage buckets add-iam-policy-binding "gs://${PROJECT}_cloudbuild" --member "serviceAccount:$DEPLOY_SA" --role roles/storage.admin -q >/dev/null
# gcloud builds submit checks the project's buckets before uploading; these three permissions only, no object access.
gcloud iam roles describe mashbakBuildStager --project "$PROJECT" >/dev/null 2>&1 || \
  gcloud iam roles create mashbakBuildStager --project "$PROJECT" --title "Cloud Build source staging (mashbak deploy)" \
    --permissions storage.buckets.create,storage.buckets.get,storage.buckets.list --stage GA -q >/dev/null
gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$DEPLOY_SA" \
  --role "projects/$PROJECT/roles/mashbakBuildStager" --condition None -q >/dev/null
# The deployer creates the migrate job from the built image, so it reads the image repository.
gcloud artifacts repositories add-iam-policy-binding mashbak --project "$PROJECT" --location "$REGION" \
  --member "serviceAccount:$DEPLOY_SA" --role roles/artifactregistry.reader -q >/dev/null
# Production service and migrate job run as mashbak-run-prod; builds run as the default build account.
for sa in "$RUN_SA" "$BUILD_SA"; do
  gcloud iam service-accounts add-iam-policy-binding "$sa" --project "$PROJECT" --member "serviceAccount:$DEPLOY_SA" --role roles/iam.serviceAccountUser -q >/dev/null
done

echo "==> GitHub trust (Workload Identity Federation)"
MAPPING="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.repository_id=assertion.repository_id,attribute.ref=assertion.ref,attribute.workflow_ref=assertion.job_workflow_ref,attribute.environment=assertion.environment"
CONDITION="assertion.repository_id == '$REPO_ID' && assertion.ref == 'refs/heads/main' && assertion.job_workflow_ref == '$REPO/.github/workflows/deploy.yml@refs/heads/main' && assertion.environment == 'production'"
gcloud iam workload-identity-pools describe "$POOL" --project "$PROJECT" --location global >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools create "$POOL" --project "$PROJECT" --location global --display-name "GitHub Actions"
if gcloud iam workload-identity-pools providers describe "$PROVIDER" --project "$PROJECT" --location global --workload-identity-pool "$POOL" >/dev/null 2>&1; then
  gcloud iam workload-identity-pools providers update-oidc "$PROVIDER" --project "$PROJECT" --location global --workload-identity-pool "$POOL" \
    --attribute-mapping "$MAPPING" --attribute-condition "$CONDITION"
else
  gcloud iam workload-identity-pools providers create-oidc "$PROVIDER" --project "$PROJECT" --location global --workload-identity-pool "$POOL" \
    --display-name "mashbak.org deploy" --issuer-uri "https://token.actions.githubusercontent.com" \
    --attribute-mapping "$MAPPING" --attribute-condition "$CONDITION"
fi
gcloud iam service-accounts add-iam-policy-binding "$DEPLOY_SA" --project "$PROJECT" --role roles/iam.workloadIdentityUser \
  --member "principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/$POOL/attribute.repository_id/$REPO_ID" -q >/dev/null

WIF="projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/$POOL/providers/$PROVIDER"
echo "==> repository variables on $REPO"
gh variable set GCP_WIF_PROVIDER --repo "$REPO" --body "$WIF"
gh variable set GCP_DEPLOY_SA --repo "$REPO" --body "$DEPLOY_SA"

echo "Done. Every push to main now deploys mashbak.org after CI passes; Actions, Deploy, Run workflow (branch main) deploys by hand."
echo "From now on, deploy only from $REPO: stop running deploy/deploy.sh production from any other copy of the code."
