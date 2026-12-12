#!/usr/bin/env bash
# Run a local Home Assistant test instance in Docker, reachable from this Mac only.
#
#   scripts/test-ha.sh up   <name> <port> <config-dir>   start (or recreate) the container
#   scripts/test-ha.sh down <name>                        stop and remove the container (config stays)
#
# The port is bound to 127.0.0.1, never to every interface: a test instance talks to real
# devices and must not be reachable from the network. The image follows HA_IMAGE.
set -euo pipefail

HA_IMAGE="${HA_IMAGE:-ghcr.io/home-assistant/home-assistant:2026.12.1}"

usage() { sed -n '2,8p' "$0" >&2; exit 2; }

cmd="${1:-}"
case "$cmd" in
  up)
    [ $# -eq 4 ] || usage
    name="$2" port="$3" config="$4"
    mkdir -p "$config"
    if docker inspect "$name" >/dev/null 2>&1; then
      docker rm -f "$name" >/dev/null
    fi
    docker run -d --name "$name" --restart unless-stopped \
      -e TZ=Europe/Berlin \
      -p "127.0.0.1:${port}:8123" \
      -v "$(cd "$config" && pwd)":/config \
      "$HA_IMAGE" >/dev/null
    echo "$name: http://127.0.0.1:${port}/"
    ;;
  down)
    [ $# -eq 2 ] || usage
    docker rm -f "$2" >/dev/null && echo "$2: removed"
    ;;
  *) usage ;;
esac
