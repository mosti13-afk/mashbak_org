#!/usr/bin/env bash
# Read-only checks of the production WhatsApp setup through Dualhook (PLAN D90, D91). Prints no secret value: only
# lengths, status codes, dates and template statuses. Run in Cloud Shell:
#   git show FETCH_HEAD:scripts/wa-check.sh | bash
set -u
P=mashbak-514315
s() { gcloud secrets versions access latest --project "$P" --secret "$1"; }
K=$(s mashbak-prod-whatsapp-webhook-path-key)
T=$(s mashbak-prod-whatsapp-verify-token)
ET=$(jq -rn --arg v "$T" '$v|@uri')
echo "== verify token: ${#T} characters, $(printf %s "$T" | tr -d 'A-Za-z0-9' | wc -c) not letters or digits, stored value ends with a newline: $( [ "$(s mashbak-prod-whatsapp-verify-token | tail -c1 | od -An -tx1 | tr -d ' ')" = 0a ] && echo yes || echo no )"
echo "== path key: ${#K} characters"
url="https://mashbak.org/api/webhooks/whatsapp/$K"
for c in 12345 abcXYZ; do
  printf 'right token, check code %-7s -> HTTP ' "$c"; curl -s -o /dev/null -w '%{http_code}\n' "$url?hub.mode=subscribe&hub.verify_token=$ET&hub.challenge=$c"
done
printf 'wrong token                    -> HTTP '; curl -s -o /dev/null -w '%{http_code}\n' "$url?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=12345"
printf 'wrong path key                 -> HTTP '; curl -s -o /dev/null -w '%{http_code}\n' "https://mashbak.org/api/webhooks/whatsapp/wrongkey?hub.mode=subscribe&hub.verify_token=$ET&hub.challenge=12345"
echo "== verify token versions:"; gcloud secrets versions list mashbak-prod-whatsapp-verify-token --project "$P" --format='value(name,createTime,state)'
echo "== production revision:"; gcloud run revisions list --service mashbak --region europe-west1 --project "$P" --limit 1 --format='value(name,metadata.creationTimestamp)'
echo "== templates in WABA 1128909846160343:"
curl -s -H "Authorization: Bearer $(s mashbak-prod-dualhook-key)" "https://api.dualhook.com/v25.0/1128909846160343/message_templates?fields=name,language,status&limit=100" \
  | jq -r '.data[] | .status' | sort | uniq -c
echo "== done"
