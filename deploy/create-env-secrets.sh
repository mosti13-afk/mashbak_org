#!/usr/bin/env bash
# Creates the random per-environment secrets in Secret Manager and lets the Cloud Run service account read them.
#   deploy/create-env-secrets.sh prod|staging
# Values are generated and piped straight in; nothing is printed. Existing secrets are left alone.
# Provider secrets (Microsoft, Anthropic, WhatsApp, Twilio) come from their consoles: see deploy/README.md.
set -euo pipefail

ENV="${1:?usage: deploy/create-env-secrets.sh prod|staging}"
[[ "$ENV" == prod || "$ENV" == staging ]] || { echo "env must be prod or staging" >&2; exit 2; }
PROJECT="${PROJECT:-mashbak-514315}"
# Each environment's secrets are readable only by its own runtime identity (security review 11 Nov): production
# mashbak-run-prod, staging mashbak-run.
if [[ "$ENV" == prod ]]; then SA="mashbak-run-prod@$PROJECT.iam.gserviceaccount.com"; else SA="mashbak-run@$PROJECT.iam.gserviceaccount.com"; fi
gcloud iam service-accounts describe "$SA" --project "$PROJECT" >/dev/null 2>&1 || {
  echo "service account $SA does not exist: deploy/README.md \"Production service account\" first" >&2; exit 1; }

# name:length
SPECS=("db-owner-password:32" "db-password:32" "session-secret:48" "cron-secret:40" "whatsapp-webhook-path-key:48")

for spec in "${SPECS[@]}"; do
  name="mashbak-$ENV-${spec%%:*}"
  len="${spec##*:}"
  action=create
  if gcloud secrets describe "$name" --project "$PROJECT" >/dev/null 2>&1; then
    action=add   # exists without a usable value until proven otherwise (an earlier run may have stopped half way)
    if [[ -n "$(gcloud secrets versions list "$name" --project "$PROJECT" --filter=state=ENABLED --format='value(name)' --limit 1)" ]]; then
      action=""
      echo "exists  $name"
    fi
  fi
  if [[ -n "$action" ]]; then
    # Generated in a subshell without pipefail: tr gets SIGPIPE when head has enough, which is expected.
    value="$(set +o pipefail; LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom 2>/dev/null | head -c "$len")"
    [[ ${#value} -eq $len ]] || { echo "could not generate $name" >&2; exit 1; }
    # stdout is dropped; gcloud errors stay visible on stderr.
    if [[ "$action" == create ]]; then
      printf '%s' "$value" | gcloud secrets create "$name" --project "$PROJECT" --replication-policy=automatic --data-file=- >/dev/null
      echo "created $name"
    else
      printf '%s' "$value" | gcloud secrets versions add "$name" --project "$PROJECT" --data-file=- >/dev/null
      echo "added   $name (it had no enabled version)"
    fi
    unset value
  fi
  gcloud secrets add-iam-policy-binding "$name" --project "$PROJECT" \
    --member "serviceAccount:$SA" --role roles/secretmanager.secretAccessor >/dev/null
done
echo "done: mashbak-$ENV-* secrets readable by $SA"
