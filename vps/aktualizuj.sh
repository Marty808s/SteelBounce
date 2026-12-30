#!/usr/bin/env bash
# Stáhne z GitHubu novou verzi a nasadí ji. Rozehrané online bitvy nechá dohrát (nejvýš 15 minut); s HNED=1 nečeká.
# Použití: sudo bash /opt/steel-bounce/vps/aktualizuj.sh
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Spusť to přes sudo."; exit 1; }
cd "$(dirname "${BASH_SOURCE[0]}")/.."
jako() { runuser -u steelbounce -- env HOME=/home/steelbounce "$@"; }
jako git checkout -q -- package-lock.json 2>/dev/null || true # npm si ho na serveru upravuje
jako git pull --ff-only
exec bash vps/instaluj.sh
