#!/usr/bin/env bash
# Kolik hráčů server utáhne: na jiném portu pustí zkušební server s umělými hráči. Ostrá hra běží dál.
# Použití: sudo bash /opt/steel-bounce/vps/zatez.sh            (trvá asi 6 minut)
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Spusť to přes sudo."; exit 1; }
NODE=/opt/steel-bounce-node/bin
[ -x "$NODE/node" ] || { echo "Hra tu není nainstalovaná, nejdřív spusť vps/instaluj.sh"; exit 1; }
cd "$(dirname "${BASH_SOURCE[0]}")/.."
zkus() { runuser -u steelbounce -- env HOME=/home/steelbounce PATH="$NODE:/usr/bin:/bin" nice -n 10 "$NODE/node" backend/tools/zatez.mjs "$@"; echo; }
zkus 8,24,48,80,120
zkus 8,16,24,40 1
