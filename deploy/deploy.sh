#!/bin/bash
set -euo pipefail

tag=${SSH_ORIGINAL_COMMAND:-}
if [[ ! $tag =~ ^[0-9a-f]{40}$ ]]; then
  echo 'Expected a full commit hash' >&2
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
