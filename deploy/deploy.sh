#!/usr/bin/env bash
# Build, migrate and deploy Mashbak to Cloud Run.
#   deploy/deploy.sh staging|production
# One-time infrastructure (Cloud SQL, databases, secrets, service account): deploy/README.md.
set -euo pipefail
cd "$(dirname "$0")/.."

ENV_NAME="${1:-}"
PROJECT="${PROJECT:-mashbak-514315}"  # own project since 10 Nov (D43); the old shared one was project-d78ee403-2765-46a1-96a
REGION="${REGION:-europe-west1}"
INSTANCE="${INSTANCE:-mashbak-pg}"

case "$ENV_NAME" in
  staging)
    SERVICE=mashbak-staging DB_NAME=mashbak_staging DB_USER=mashbak_staging_web DB_OWNER_USER=mashbak_staging_owner
    SECRETS_PREFIX=mashbak-staging MIN_INSTANCES=0 MAX_INSTANCES=2 MEMORY=512Mi RUN_SA=mashbak-run
    SEED_ARGS=";--seed;content,demo" EXTRA_ENV=",DEMO_LOGIN=1" ;;
  production)
    SERVICE=mashbak DB_NAME=mashbak DB_USER=mashbak_prod_web DB_OWNER_USER=mashbak_prod_owner
    SECRETS_PREFIX=mashbak-prod MIN_INSTANCES=1 MAX_INSTANCES=3 MEMORY=1Gi RUN_SA=mashbak-run-prod  # one warm instance (G5, 10 Nov)
    SITE_URL="${SITE_URL:-https://mashbak.org}"  # live on mashbak.org since 12 Nov 2026: indexing, links in email and the smoke test follow it
    # Phone codes through Twilio Verify, service "Mashbak" (SMS only, 12 Nov 2026), once mashbak-prod-twilio-auth-token exists.
    # Notification SMS go through the Messaging Service below; without it they stay simulated.
    TWILIO_ACCOUNT_SID="${TWILIO_ACCOUNT_SID:?set TWILIO_ACCOUNT_SID (removed from this copy)}"
    TWILIO_VERIFY_SERVICE_SID="${TWILIO_VERIFY_SERVICE_SID:-VAd3384e4f432c2ced2ace3d2592587706}"
    # Messaging Service "Mashbak" (alphanumeric sender "Mashbak") for notification SMS (15 Nov 2026, D82)
    TWILIO_MESSAGING_SERVICE_SID="${TWILIO_MESSAGING_SERVICE_SID:-MG5011f7186ce2364fc207f5caffa14905}"
    SEED_ARGS=";--seed;content" EXTRA_ENV="" ;;  # content only (D7); never demo data
  *) echo "usage: deploy/deploy.sh staging|production" >&2; exit 2 ;;
esac
# Production runs as its own identity (security review 11 Nov: with one shared account, code deployed to staging could
# read production's secrets and uploads). SA_NAME overrides it.
SA_NAME="${SA_NAME:-$RUN_SA}"

# gcloud installed, signed in (browser sign-in if needed), project reachable, code state (production: clean main)
deploy/preflight.sh "$ENV_NAME"

# Only ever act on Mashbak resources (the old project is shared with matchbak).
for name in "$SERVICE" "$INSTANCE" "$SA_NAME" "$SECRETS_PREFIX"; do
  [[ "$name" == mashbak* ]] || { echo "refusing non-mashbak resource name: $name" >&2; exit 2; }
done

PROJECT_NUMBER="$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')"
SITE_URL="${SITE_URL:-https://$SERVICE-$PROJECT_NUMBER.$REGION.run.app}"  # staging (production sets its default above)
SA="$SA_NAME@$PROJECT.iam.gserviceaccount.com"
gcloud iam service-accounts describe "$SA" --project "$PROJECT" >/dev/null 2>&1 || {
  echo "service account $SA does not exist: one-time setup in deploy/README.md (\"Production service account\")" >&2; exit 1; }
SQL_CONN="$PROJECT:$REGION:$INSTANCE"
IMAGE="$REGION-docker.pkg.dev/$PROJECT/mashbak/app"
TAG="${TAG:-$(git rev-parse --short HEAD 2>/dev/null || echo nogit)$([[ -z "$(git status --porcelain 2>/dev/null)" ]] || echo -dirty)-$(date +%Y%m%d%H%M%S)}"

DB_ENV="APP_ENV=$ENV_NAME,DB_HOST=/cloudsql/$SQL_CONN,DB_NAME=$DB_NAME,DB_USER=$DB_USER,DB_OWNER_USER=$DB_OWNER_USER"
DB_SECRETS="DB_PASSWORD=$SECRETS_PREFIX-db-password:latest,DB_OWNER_PASSWORD=$SECRETS_PREFIX-db-owner-password:latest"

echo "==> building $IMAGE:$TAG"
gcloud builds submit --project "$PROJECT" --region "$REGION" --config cloudbuild.yaml \
  --substitutions "_IMAGE=$IMAGE,_TAG=$TAG" .

echo "==> migrating $DB_NAME"
gcloud run jobs deploy "$SERVICE-migrate" --project "$PROJECT" --region "$REGION" --image "$IMAGE:$TAG" \
  --service-account "$SA" --set-cloudsql-instances "$SQL_CONN" \
  --command node --args "^;^dist/db.mjs;migrate$SEED_ARGS" \
  --set-env-vars "$DB_ENV" --set-secrets "$DB_SECRETS" --max-retries 0 --task-timeout 600s -q
gcloud run jobs execute "$SERVICE-migrate" --project "$PROJECT" --region "$REGION" --wait -q

# Staging only: the app-level gate.
GATE_SECRET=""
if [[ "$ENV_NAME" == staging ]]; then GATE_SECRET=",STAGING_BASIC_AUTH=$SECRETS_PREFIX-basic-auth:latest"; fi

# Email through Microsoft Graph (PLAN D17), wired only once the app registration's secrets exist; otherwise simulated.
MAIL_ENV=",EMAIL_FROM=info@mashbak.org,EMAIL_REPLY_TO=info@mashbak.org"
# Google sign-in (M2 decision 2): OAuth client "Mashbak web" in mashbak-514315 (created 10 Nov, app published, origins:
# new staging URL, https://mashbak.org, https://www.mashbak.org). Not a secret. Deploys to the old project still use the
# client in Mostafa's project matchbak (762140762846).
if [[ "$PROJECT" == project-d78ee403-2765-46a1-96a ]]; then
  GOOGLE_CLIENT_ID="${GOOGLE_CLIENT_ID:-762140762846-m2aihtp81f0569sfq44n1o2tc4pssqj5.apps.googleusercontent.com}"
else
  GOOGLE_CLIENT_ID="${GOOGLE_CLIENT_ID:-379450422296-0n84mksb6t5oig76mrtb34aiol4io0kd.apps.googleusercontent.com}"
fi
MAIL_ENV="$MAIL_ENV,GOOGLE_CLIENT_ID=$GOOGLE_CLIENT_ID"
# Private uploads bucket (M3 decision 9). Bucket names are global and the old project holds mashbak-<env>-uploads, so
# buckets in mashbak-514315 carry the project suffix: mashbak-staging-uploads-514315, mashbak-prod-uploads-514315.
BUCKET_SUFFIX="-${PROJECT##*-}"
[[ "$PROJECT" == project-d78ee403-2765-46a1-96a ]] && BUCKET_SUFFIX=""  # old shared project, until its cleanup (D43)
UPLOADS_BUCKET="${UPLOADS_BUCKET:-$SECRETS_PREFIX-uploads$BUCKET_SUFFIX}"
MAIL_ENV="$MAIL_ENV,UPLOADS_BUCKET=$UPLOADS_BUCKET"
# Bulk email lane (digest, broadcast) below the Exchange limit of about 30 a minute (M4 decision 12, PLAN D17).
MAIL_ENV="$MAIL_ENV,EMAIL_BULK_PER_MINUTE=25"
MAIL_SECRETS=""
# A secret counts only when its latest version is enabled (Cloud Run binds ":latest"; a secret created empty has none).
# Not found means "not configured"; any other gcloud error stops the deploy instead of silently dropping a channel.
has_secret() {
  local out err
  err="$(mktemp)"
  if out="$(gcloud secrets versions describe latest --secret "$1" --project "$PROJECT" --format='value(state)' 2>"$err")"; then
    rm -f "$err"; [[ "$out" == ENABLED ]]; return
  fi
  if grep -q NOT_FOUND "$err"; then rm -f "$err"; return 1; fi
  echo "cannot check secret $1:" >&2; cat "$err" >&2; rm -f "$err"; exit 1
}
# Companion secrets of a configured channel must hold a value too, or gcloud run deploy fails after build and migrate.
require_secret() { has_secret "$1" || { echo "secret $1 has no enabled latest version" >&2; exit 1; }; }
if has_secret "$SECRETS_PREFIX-ms-client-secret"; then
  require_secret "$SECRETS_PREFIX-ms-tenant-id"; require_secret "$SECRETS_PREFIX-ms-client-id"
  MAIL_SECRETS=",MS_TENANT_ID=$SECRETS_PREFIX-ms-tenant-id:latest,MS_CLIENT_ID=$SECRETS_PREFIX-ms-client-id:latest,MS_CLIENT_SECRET=$SECRETS_PREFIX-ms-client-secret:latest"
fi
# M5 channels and AI (docs/plans/M5.md G-1). Each external channel is wired only once its secret exists; without it the
# app simulates the channel (logged, never sent). Secret values are created from the provider consoles, never printed.
# Mashbakni cost cap (17 Nov 2026, Mostafa: "$100 total monthly"): both apps share one Claude key, so the two caps add up
# to $100 (production $90, staging $10); the Anthropic Console spend limit on that key is set to $100 as the backstop.
if [[ "$ENV_NAME" == production ]]; then AI_CAP=90; else AI_CAP=10; fi
MAIL_ENV="$MAIL_ENV,AI_MONTHLY_CAP_USD=$AI_CAP,WHATSAPP_BULK_PER_MINUTE=60"
if [[ "$ENV_NAME" == staging ]]; then WA_PHONE_ID=1052308371306414; else WA_PHONE_ID=1176186188912998; fi  # D18: Meta test number on staging
if has_secret "$SECRETS_PREFIX-whatsapp-token"; then
  require_secret "$SECRETS_PREFIX-whatsapp-app-secret"; require_secret "$SECRETS_PREFIX-whatsapp-verify-token"
  # WHATSAPP_PAUSED=1 (17 Nov 2026, D89): no sending number while the number moves to the WhatsApp Business app and back
  # (Coexistence). Without WHATSAPP_PHONE_NUMBER_ID the app treats WhatsApp as not connected, so members get those
  # messages by email and are not offered WhatsApp; templates, the inbox webhook and the send page's list stay.
  if [[ "${WHATSAPP_PAUSED:-}" == 1 ]]; then
    echo "WhatsApp paused: deploying without a sending number (messages go by email)"
  else
    MAIL_ENV="$MAIL_ENV,WHATSAPP_PHONE_NUMBER_ID=${WHATSAPP_PHONE_NUMBER_ID:-$WA_PHONE_ID}"
  fi
  # D86: the WhatsApp Business account whose approved templates fill the send page's dropdown (production only; staging shows samples)
  if [[ "$ENV_NAME" == production ]]; then MAIL_ENV="$MAIL_ENV,WHATSAPP_WABA_ID=${WHATSAPP_WABA_ID:-2115618739265289}"; fi
  # D90: WHATSAPP_VIA=dualhook sends through Dualhook's Graph-compatible runtime (Coexistence number) with its dh_live key,
  # kept in its own secret so the Meta token stays for a switch back
  WA_TOKEN_SECRET="$SECRETS_PREFIX-whatsapp-token"
  if [[ "${WHATSAPP_VIA:-}" == dualhook ]]; then
    require_secret "$SECRETS_PREFIX-dualhook-key"; WA_TOKEN_SECRET="$SECRETS_PREFIX-dualhook-key"
    # The Coexistence signup made a new WhatsApp account and number id: both must be given, digits only (a stray comma
    # would break --set-env-vars, and the webhook drops events for any other account)
    [[ "${WHATSAPP_WABA_ID:-}" =~ ^[0-9]+$ && "${WHATSAPP_PHONE_NUMBER_ID:-}" =~ ^[0-9]+$ ]] || {
      echo "WHATSAPP_VIA=dualhook needs WHATSAPP_WABA_ID and WHATSAPP_PHONE_NUMBER_ID (digits)" >&2; exit 1; }
    MAIL_ENV="$MAIL_ENV,WHATSAPP_VIA=dualhook"; echo "WhatsApp through Dualhook (api.dualhook.com)"
    # Member replies come through Dualhook's Webhook Override at /api/webhooks/whatsapp/<path key> (signed with
    # Dualhook's secret, so the long random path is the check); without the secret that route stays off
    if has_secret "$SECRETS_PREFIX-whatsapp-webhook-path-key"; then
      MAIL_SECRETS="$MAIL_SECRETS,WHATSAPP_WEBHOOK_PATH_KEY=$SECRETS_PREFIX-whatsapp-webhook-path-key:latest"
    fi
  fi
  MAIL_SECRETS="$MAIL_SECRETS,WHATSAPP_TOKEN=$WA_TOKEN_SECRET:latest,WHATSAPP_APP_SECRET=$SECRETS_PREFIX-whatsapp-app-secret:latest,WHATSAPP_VERIFY_TOKEN=$SECRETS_PREFIX-whatsapp-verify-token:latest"
fi
if has_secret "$SECRETS_PREFIX-twilio-auth-token"; then
  # Non-secret Twilio ids come from the environment of whoever deploys (TWILIO_ACCOUNT_SID, TWILIO_MESSAGING_SERVICE_SID, TWILIO_VERIFY_SERVICE_SID, TWILIO_VERIFY_CHANNELS).
  for v in TWILIO_ACCOUNT_SID TWILIO_MESSAGING_SERVICE_SID TWILIO_VERIFY_SERVICE_SID TWILIO_VERIFY_CHANNELS; do
    [[ -n "${!v:-}" ]] && MAIL_ENV="$MAIL_ENV,$v=${!v}"
  done
  MAIL_SECRETS="$MAIL_SECRETS,TWILIO_AUTH_TOKEN=$SECRETS_PREFIX-twilio-auth-token:latest"
fi
# Shared calendar invites (PLAN D85): the OAuth client "Mashbak calendar" in mashbak-514315, stored by
# deploy/add-gcal-secrets.sh. The Google account itself is connected from Admin > Events (refresh token in the database).
if has_secret "$SECRETS_PREFIX-gcal-client-secret"; then
  require_secret "$SECRETS_PREFIX-gcal-client-id"
  MAIL_ENV="$MAIL_ENV,GCAL_ACCOUNT=${GCAL_ACCOUNT:-mashbak@co-impact.org.il}"
  MAIL_SECRETS="$MAIL_SECRETS,GCAL_CLIENT_ID=$SECRETS_PREFIX-gcal-client-id:latest,GCAL_CLIENT_SECRET=$SECRETS_PREFIX-gcal-client-secret:latest"
fi
# Mashbakni (D12, D41). The Anthropic API when $SECRETS_PREFIX-anthropic-api-key exists (Mohammad's choice 10 Nov 2026,
# while Google denies Claude quota on Vertex); env.ts prices cache reads at the provider's rate.
# Otherwise Vertex only when asked for: AI_LIVE=1 deploy/deploy.sh <env>. With neither, Mashbakni is off.
if has_secret "$SECRETS_PREFIX-anthropic-api-key"; then
  MAIL_ENV="$MAIL_ENV,AI_PROVIDER=anthropic,ANTHROPIC_MODEL=claude-sonnet-5-5"
  MAIL_SECRETS="$MAIL_SECRETS,ANTHROPIC_API_KEY=$SECRETS_PREFIX-anthropic-api-key:latest"
elif [[ "${AI_LIVE:-}" == 1 ]]; then
  MAIL_ENV="$MAIL_ENV,GOOGLE_CLOUD_PROJECT=$PROJECT,VERTEX_REGION=global,ANTHROPIC_MODEL=claude-sonnet-5-5"
fi
# Staging sends real mail only to these addresses (comma separated in, semicolon separated to Cloud Run).
if [[ "$ENV_NAME" == staging && -n "${SEND_ALLOWLIST:-}" ]]; then MAIL_ENV="$MAIL_ENV,SEND_ALLOWLIST=${SEND_ALLOWLIST//,/;}"; fi

echo "==> deploying $SERVICE"
gcloud run deploy "$SERVICE" --project "$PROJECT" --region "$REGION" --image "$IMAGE:$TAG" \
  --service-account "$SA" --set-cloudsql-instances "$SQL_CONN" \
  --allow-unauthenticated --port 8080 --cpu 1 --memory "$MEMORY" --cpu-boost \
  --min-instances "$MIN_INSTANCES" --max-instances "$MAX_INSTANCES" --concurrency 80 --timeout 300 \
  --startup-probe "httpGet.path=/api/health,initialDelaySeconds=0,periodSeconds=3,failureThreshold=20,timeoutSeconds=3" \
  --set-env-vars "$DB_ENV,SITE_URL=$SITE_URL$EXTRA_ENV$MAIL_ENV" \
  --set-secrets "$DB_SECRETS,SESSION_SECRET=$SECRETS_PREFIX-session-secret:latest,CRON_SECRET=$SECRETS_PREFIX-cron-secret:latest,NEXT_SERVER_ACTIONS_ENCRYPTION_KEY=mashbak-actions-key:latest$GATE_SECRET$MAIL_SECRETS" -q

gcloud run services describe "$SERVICE" --project "$PROJECT" --region "$REGION" --format='value(status.url,status.latestReadyRevisionName)'

echo "==> smoke test $SITE_URL"
SMOKE_BASIC_AUTH=""
if [[ "$ENV_NAME" == staging ]]; then
  SMOKE_BASIC_AUTH="$(gcloud secrets versions access latest --secret "$SECRETS_PREFIX-basic-auth" --project "$PROJECT")" || {
    echo "deployed, but cannot read $SECRETS_PREFIX-basic-auth for the smoke test (needs Secret Manager Secret Accessor or Owner); run scripts/smoke.mjs by hand" >&2
    exit 1
  }
fi
# A brand-new service answers 401 for a minute or two while the allUsers invoker binding propagates
# (Google's front end checks the Authorization header until then), so retry before calling it failed.
smoke_ok=0
for attempt in 1 2 3 4; do
  if SMOKE_BASIC_AUTH="$SMOKE_BASIC_AUTH" node scripts/smoke.mjs "$SITE_URL"; then smoke_ok=1; break; fi
  [[ $attempt -lt 4 ]] && { echo "smoke attempt $attempt failed, retrying in 30 s"; sleep 30; }
done
if [[ $smoke_ok -ne 1 ]]; then
  echo "SMOKE TEST FAILED. The new revision is serving. If only the domain fails (DNS or certificate), the revision is fine:" >&2
  echo "  check with: node scripts/smoke.mjs https://$SERVICE-$PROJECT_NUMBER.$REGION.run.app" >&2
  echo "Otherwise roll back with:" >&2
  echo "  gcloud run services update-traffic $SERVICE --to-revisions <previous revision>=100 --region $REGION --project $PROJECT" >&2
  exit 1
fi
