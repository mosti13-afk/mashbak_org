#!/usr/bin/env bash
# Checks this machine can deploy Mashbak, and signs in to Google Cloud if needed.
#   deploy/preflight.sh staging|production
# deploy/deploy.sh runs it first; you can also run it on its own. Steps: docs/ONBOARDING.md "Deploy".
set -euo pipefail
cd "$(dirname "$0")/.."

ENV_NAME="${1:-staging}"
PROJECT="${PROJECT:-mashbak-514315}"  # own project since 10 Nov (D43)
fail() { echo "preflight: $*" >&2; exit 1; }

# 1. Google Cloud CLI installed
if ! command -v gcloud >/dev/null 2>&1; then
  fail "gcloud is not installed. macOS: brew install --cask google-cloud-sdk (or https://cloud.google.com/sdk/docs/install), then run this again."
fi
echo "ok   $(gcloud --version 2>/dev/null | head -1)"

# 2. Signed in with a working token; otherwise open the browser sign-in
active_account() { gcloud auth list --filter=status:ACTIVE --format='value(account)' 2>/dev/null | head -1 || true; }
account="$(active_account)"
if [[ -z "$account" ]] || ! gcloud auth print-access-token >/dev/null 2>&1; then
  echo "..   not signed in to Google Cloud: opening the browser sign-in (gcloud auth login)"
  gcloud auth login || fail "gcloud auth login did not complete."
  account="$(active_account)"
fi
[[ -n "$account" ]] || fail "still not signed in to Google Cloud."
echo "ok   signed in as $account"

# 3. Access to the Mashbak project (shared with matchbak; never act on matchbak* resources)
gcloud projects describe "$PROJECT" --format='value(projectId)' >/dev/null 2>&1 \
  || fail "$account cannot open project $PROJECT. Ask Mohammad for access (roles listed in docs/ONBOARDING.md)."
gcloud run services list --project "$PROJECT" --region europe-west1 --limit 1 >/dev/null 2>&1 \
  || fail "$account cannot list Cloud Run services in $PROJECT (missing role, see docs/ONBOARDING.md)."
echo "ok   project $PROJECT reachable"

# 4. Code state: production deploys only from a clean main that matches origin
if [[ "$ENV_NAME" == production ]]; then
  [[ "$(git rev-parse --abbrev-ref HEAD)" == main ]] || fail "production deploys only from main."
  [[ -z "$(git status --porcelain)" ]] || fail "working tree is not clean."
  git fetch -q origin main || fail "cannot fetch origin/main (offline or no GitHub access)."
  [[ "$(git rev-parse HEAD)" == "$(git rev-parse origin/main)" ]] || fail "local main differs from origin/main."
elif [[ -n "$(git status --porcelain)" ]]; then
  echo "warn uncommitted changes: the image tag will end in -dirty"
fi
echo "ok   preflight passed for $ENV_NAME"
