#!/usr/bin/env bash
# Stores the OAuth client of the shared calendar invites (PLAN D85) for one environment in Secret Manager.
#   deploy/add-gcal-secrets.sh prod|staging      paste the client ID and the client secret into hidden prompts
# The client is "Mashbak calendar" (Web application) in mashbak-514315, with the redirect URI
# https://mashbak.org/api/admin/calendar/callback (production). Nothing secret is printed. The next
# `deploy/deploy.sh <env>` wires it; then an admin connects the Google account from Admin > Events.
set -euo pipefail

ENV="${1:?usage: deploy/add-gcal-secrets.sh prod|staging}"
[[ "$ENV" == prod || "$ENV" == staging ]] || { echo "env must be prod or staging" >&2; exit 2; }
PROJECT="${PROJECT:-mashbak-514315}"
if [[ "$ENV" == prod ]]; then SA="mashbak-run-prod@$PROJECT.iam.gserviceaccount.com"; else SA="mashbak-run@$PROJECT.iam.gserviceaccount.com"; fi

put() {
  local name="$1"
  if gcloud secrets describe "$name" --project "$PROJECT" >/dev/null 2>&1; then
    gcloud secrets versions add "$name" --project "$PROJECT" --data-file=- >/dev/null
    echo "updated $name"
  else
    gcloud secrets create "$name" --project "$PROJECT" --replication-policy=automatic --data-file=- >/dev/null
    echo "created $name"
  fi
  gcloud secrets add-iam-policy-binding "$name" --project "$PROJECT" \
    --member "serviceAccount:$SA" --role roles/secretmanager.secretAccessor >/dev/null
}

read -rsp "Paste the client ID, then press Enter (nothing will show): " CID; echo
read -rsp "Paste the client secret, then press Enter (nothing will show): " CSEC; echo
CID="${CID//[[:space:]]/}"; CSEC="${CSEC//[[:space:]]/}"
[[ "$CID" =~ ^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$ ]] || { echo "That does not look like a Google client ID. Nothing was saved." >&2; exit 1; }
[[ ${#CSEC} -ge 20 && ${#CSEC} -le 100 ]] || { echo "That does not look like a client secret (${#CSEC} characters). Nothing was saved." >&2; exit 1; }
printf '%s' "$CID" | put "mashbak-$ENV-gcal-client-id"
printf '%s' "$CSEC" | put "mashbak-$ENV-gcal-client-secret"
unset CID CSEC
echo "Done. Deploy, then connect the Google account from Admin > Events."
