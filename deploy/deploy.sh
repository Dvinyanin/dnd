#!/bin/bash
set -euo pipefail

tag=${SSH_ORIGINAL_COMMAND:-}
if [[ ! $tag =~ ^[0-9a-f]{40}$ ]]; then
  echo 'Expected a full commit hash' >&2
  exit 1
fi

read -r -t 10 admin_hash || true
admin_hash=${admin_hash%$'\r'}
if [[ -n $admin_hash && ! $admin_hash =~ ^[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$ ]]; then
  echo 'ADMIN_PASSWORD_HASH is not made by npm run hash-password' >&2
  exit 1
fi

cd /opt/dnd
exec 9>.lock
flock 9

image=ghcr.io/dvinyanin/dnd
previous=$(cat .env 2>/dev/null || true)

start() {
  docker compose up -d --wait --wait-timeout 90 </dev/null
}

docker pull -q "$image:$tag" </dev/null
echo "IMAGE_TAG=$tag" >.env
if [[ -n $admin_hash ]]; then
  (umask 077 && echo "ADMIN_PASSWORD_HASH=$admin_hash" >app.env)
fi

if ! start; then
  docker compose logs --tail 30 app </dev/null || true
  if [[ -n $previous ]]; then
    echo "$previous" >.env
    start
  fi
  echo "Deploy of $tag failed" >&2
  exit 1
fi

docker image ls "$image" --format '{{.Repository}}:{{.Tag}}' |
  { grep -v ":$tag\$" || true; } |
  xargs -r docker image rm >/dev/null

echo "Deployed $tag"
