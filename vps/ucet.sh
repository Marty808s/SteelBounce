#!/usr/bin/env bash
# Správa hráčských účtů. Bez příkazu vypíše nápovědu.
# Použití: sudo bash /opt/steel-bounce/vps/ucet.sh pocet
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Spusť to přes sudo."; exit 1; }
NODE=/opt/steel-bounce-node/bin
cd "$(dirname "${BASH_SOURCE[0]}")/../backend"
exec runuser -u steelbounce -- env HOME=/home/steelbounce DATA_DIR=/var/lib/steel-bounce PATH="$NODE:/usr/bin:/bin" "$NODE/node" --disable-warning=ExperimentalWarning ../node_modules/tsx/dist/cli.mjs tools/ucet.ts "$@"
