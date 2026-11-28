#!/usr/bin/env bash
# Stores the WhatsApp (Meta Cloud API) secrets for one environment in Secret Manager (deploy/README.md, "M5 channels").
#   deploy/add-whatsapp-secrets.sh staging|prod            type the token and the app secret into hidden prompts
#   deploy/add-whatsapp-secrets.sh prod --from staging     copy both from another environment, nothing is typed
# Nothing secret is printed: values go from the hidden prompt (or from Secret Manager) straight into Secret Manager.
# The script only reports lengths and whether Meta accepts the token for this environment's phone number.
# The verify token (for the webhook handshake) is random and made here when it does not exist yet.
# The next `deploy/deploy.sh <env>` wires WhatsApp as soon as mashbak-<env>-whatsapp-token exists, so run this for
# prod only when production should start sending.
set -euo pipefail

ENV="${1:?usage: deploy/add-whatsapp-secrets.sh staging|prod [--from staging|prod]}"
[[ "$ENV" == prod || "$ENV" == staging ]] || { echo "env must be prod or staging" >&2; exit 2; }
PROJECT="${PROJECT:-mashbak-514315}"
# The service account that runs the environment reads its secrets: production mashbak-run-prod (security review,
# 11 Nov 2026), staging mashbak-run, as in create-env-secrets.sh. Staging must never read a production secret.
if [[ "$ENV" == prod ]]; then SA="mashbak-run-prod@$PROJECT.iam.gserviceaccount.com"; else SA="mashbak-run@$PROJECT.iam.gserviceaccount.com"; fi
API="${WHATSAPP_API_VERSION:-v27.0}"
if [[ "$ENV" == staging ]]; then PHONE_ID=1052308371306414; else PHONE_ID=1176186188912998; fi  # D18, same ids as deploy.sh

# put <secret name>: the value comes on stdin; creates the secret or adds a version; lets Cloud Run read it.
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

if [[ "${2:-}" == --from ]]; then
  SRC="${3:?--from needs staging or prod}"
  [[ "$SRC" == prod || "$SRC" == staging ]] && [[ "$SRC" != "$ENV" ]] || { echo "--from must be the other environment" >&2; exit 2; }
  TOKEN="$(gcloud secrets versions access latest --secret "mashbak-$SRC-whatsapp-token" --project "$PROJECT")"
  APPSEC="$(gcloud secrets versions access latest --secret "mashbak-$SRC-whatsapp-app-secret" --project "$PROJECT")"
else
  read -rsp "Paste the system user access token, then press Enter (nothing will show): " TOKEN; echo
  read -rsp "Paste the app secret, then press Enter (nothing will show): " APPSEC; echo
fi
TOKEN="${TOKEN//[[:space:]]/}"; APPSEC="${APPSEC//[[:space:]]/}"
[[ ${#TOKEN} -ge 100 ]] || { echo "That does not look like an access token (${#TOKEN} characters). Nothing was saved." >&2; exit 1; }
[[ "$APPSEC" =~ ^[0-9a-f]{32}$ ]] || { echo "The app secret should be 32 letters and digits (got ${#APPSEC}). Nothing was saved." >&2; exit 1; }

# Ask Meta whether this token may use this environment's phone number. Only the HTTP status is shown.
status="$(printf 'Authorization: Bearer %s' "$TOKEN" | curl -s -o /dev/null -w '%{http_code}' -H @- \
  "https://graph.facebook.com/$API/$PHONE_ID?fields=verified_name" || true)"
if [[ "$status" == 200 ]]; then
  echo "Meta accepts the token for the $ENV phone number."
else
  echo "Meta answered $status for the $ENV phone number ($PHONE_ID). The token is saved anyway;" >&2
  echo "check that the system user has the WhatsApp account of this number among its assets." >&2
fi

printf '%s' "$TOKEN" | put "mashbak-$ENV-whatsapp-token"
printf '%s' "$APPSEC" | put "mashbak-$ENV-whatsapp-app-secret"
unset TOKEN APPSEC

VERIFY="mashbak-$ENV-whatsapp-verify-token"
if [[ -n "$(gcloud secrets versions list "$VERIFY" --project "$PROJECT" --filter=state=ENABLED --format='value(name)' --limit 1 2>/dev/null)" ]]; then
  echo "exists  $VERIFY"
else
  value="$(set +o pipefail; LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom 2>/dev/null | head -c 40)"
  [[ ${#value} -eq 40 ]] || { echo "could not generate $VERIFY" >&2; exit 1; }
  printf '%s' "$value" | put "$VERIFY"
  unset value
fi
echo "done: WhatsApp secrets for $ENV are in place. Next: deploy/deploy.sh $([[ "$ENV" == prod ]] && echo production || echo staging), then the webhook."
