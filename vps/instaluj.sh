#!/usr/bin/env bash
# Nainstaluje nebo obnoví Steel Bounce na serveru s Ubuntu.
# Použití: sudo bash vps/instaluj.sh IP_ADRESA     (později místo IP doména)
# Jde spustit opakovaně. Ostatní weby na serveru nechává být.
set -Eeuo pipefail
trap 'echo; echo "CHYBA na řádku $LINENO, instalace nedoběhla. Pošli mi posledních 20 řádků výpisu."' ERR
konec() { echo; echo "STOP: $*"; trap - ERR; exit 1; }
krok() { echo; echo "== $*"; }

SLOZKA="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
UZIVATEL=steelbounce
NODE=/opt/steel-bounce-node
WEB=/var/www/steel-bounce
NASTAVENI=/etc/steel-bounce.adresa
SITE=/etc/nginx/sites-available/steel-bounce
PORT=5174

[ "$(id -u)" = 0 ] || konec "spusť to přes sudo: sudo bash vps/instaluj.sh IP_ADRESA"
ADRESA="${1:-$(cat "$NASTAVENI" 2>/dev/null || true)}"
[[ "$ADRESA" =~ ^[A-Za-z0-9.-]+$ ]] || konec "chybí IP adresa. Příklad: sudo bash vps/instaluj.sh 203.0.113.5"
[[ "$SLOZKA" == /root* || "$SLOZKA" == /home/* ]] && konec "projekt musí být v /opt/steel-bounce, ne v $SLOZKA"

krok "Kontrola, jestli tu neběží něco jiného"
export DEBIAN_FRONTEND=noninteractive
KDO="$(ss -Htlnp 'sport = :80' | grep -v nginx || true)"
[ -z "$KDO" ] || konec "port 80 už používá jiný program: $KDO"
if ! systemctl is-active --quiet steel-bounce; then
  KDO="$(ss -Htlnp "sport = :$PORT")"
  [ -z "$KDO" ] || konec "port $PORT už používá jiný program: $KDO"
fi

krok "Potřebné programy"
apt-get update -qq
apt-get install -y -qq nginx curl ca-certificates xz-utils git >/dev/null

if [ ! -x "$NODE/bin/node" ]; then
  krok "Node.js jen pro tuhle hru (případný jiný Node.js zůstane beze změny)"
  case "$(uname -m)" in x86_64) A=x64;; aarch64) A=arm64;; *) konec "neznámý procesor $(uname -m)";; esac
  T="$(mktemp -d)"; URL=https://nodejs.org/dist/latest-v22.x
  curl -fsSL "$URL/SHASUMS256.txt" -o "$T/soucty"
  SOUBOR="$(awk '{print $2}' "$T/soucty" | grep -E "^node-v[0-9.]+-linux-$A\.tar\.xz$")"
  curl -fsSL "$URL/$SOUBOR" -o "$T/$SOUBOR"
  (cd "$T" && grep " $SOUBOR\$" soucty | sha256sum -c --quiet -)
  mkdir -p "$NODE"; tar -xJf "$T/$SOUBOR" -C "$NODE" --strip-components=1; rm -rf "$T"
fi
export PATH="$NODE/bin:$PATH"; echo "Node.js $(node -v)"

krok "Součásti hry"
id "$UZIVATEL" >/dev/null 2>&1 || useradd --system --create-home --shell /usr/sbin/nologin "$UZIVATEL"
chown -R "$UZIVATEL:" "$SLOZKA"
# Jedna součást se stahuje z GitHubu přes git; https funguje i bez přihlašovacího klíče
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=url.https://github.com/.insteadOf GIT_CONFIG_VALUE_0=ssh://git@github.com/
jako() { runuser -u "$UZIVATEL" -- env HOME="/home/$UZIVATEL" PATH="$PATH" "$@"; }
cd "$SLOZKA"
if [ -f package-lock.json ]; then jako npm ci --no-audit --no-fund; else jako npm install --no-audit --no-fund; fi

krok "Sestavení hry"
jako npm run build -w frontend
[ -f frontend/dist/index.html ] || konec "sestavená hra chybí"
mkdir -p "$WEB"; rm -rf "$WEB.nova" "$WEB.stara"
cp -r frontend/dist "$WEB.nova"
mv "$WEB" "$WEB.stara"; mv "$WEB.nova" "$WEB"; rm -rf "$WEB.stara"
chmod -R a+rX "$WEB"

krok "Server pro online hru"
cat > /etc/systemd/system/steel-bounce.service <<UNIT
[Unit]
Description=Steel Bounce, server pro online hru
After=network.target

[Service]
User=$UZIVATEL
WorkingDirectory=$SLOZKA/backend
Environment=NODE_ENV=production HOST=127.0.0.1 PORT=$PORT PATH=$NODE/bin:/usr/bin:/bin
ExecStart=$NODE/bin/node $SLOZKA/node_modules/tsx/dist/cli.mjs server.ts
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=full
PrivateTmp=true

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable steel-bounce
systemctl restart steel-bounce

krok "Nginx"
if [ -f "$SITE" ] && grep -q "managed by Certbot" "$SITE" && [ "$ADRESA" = "$(cat "$NASTAVENI" 2>/dev/null || true)" ]; then
  echo "Nastavení s HTTPS nechávám beze změny."
else
[ -f "$SITE" ] && cp "$SITE" "$SITE.zaloha"
cat > "$SITE" <<NGINX
map \$http_upgrade \$steel_bounce_connection { default upgrade; '' close; }

server {
    listen 80;
    server_name $ADRESA;
    root $WEB;
    index index.html;

    gzip on;
    gzip_types text/css application/javascript text/javascript image/svg+xml application/json;

    # Připojení do online bitvy: /{processId}/{roomId}
    location ~ ^/[A-Za-z0-9_-]+/[A-Za-z0-9_-]+\$ {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection \$steel_bounce_connection;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }
    location /matchmake/ {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
    location = /health { proxy_pass http://127.0.0.1:$PORT; }

    # Sestavené soubory mají v názvu otisk, takže se můžou pamatovat dlouho; stránka samotná ne
    location /assets/ { expires 30d; try_files \$uri =404; }
    location / { add_header Cache-Control "no-cache"; try_files \$uri \$uri/ /index.html; }
}
NGINX
fi
ln -sfn "$SITE" /etc/nginx/sites-enabled/steel-bounce
if ! nginx -t; then rm -f /etc/nginx/sites-enabled/steel-bounce; konec "nastavení nginx má chybu, vypnul jsem ho, ostatní weby běží dál"; fi
systemctl enable nginx
systemctl reload-or-restart nginx
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then ufw allow 80/tcp; fi
echo "$ADRESA" > "$NASTAVENI"

krok "Kontrola"
for _ in $(seq 30); do curl -fsS "http://127.0.0.1:$PORT/health" >/dev/null 2>&1 && break; sleep 1; done
if ! curl -fsS "http://127.0.0.1:$PORT/health" >/dev/null; then
  journalctl -u steel-bounce -n 20 --no-pager || true
  konec "server pro online hru se nerozběhl"
fi
P=http; grep -q "listen 443" "$SITE" && P=https
[ "$P" = https ] || curl -fsS -H "Host: $ADRESA" http://127.0.0.1/ | grep -i "<html" >/dev/null || konec "nginx hru neukazuje"
echo; echo "HOTOVO. Hra běží na $P://$ADRESA/"
