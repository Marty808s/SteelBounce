#!/usr/bin/env bash
# Nainstaluje nebo obnoví Steel Bounce na serveru s Ubuntu.
# Použití: sudo bash vps/instaluj.sh DOMENA        (nebo IP adresa, když doména ještě není)
# S doménou zařídí i HTTPS: certifikát od Let's Encrypt, který se sám obnovuje.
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
STARA_IP=/etc/steel-bounce.stara-ip
SPOLECNE=/etc/nginx/steel-bounce-hra.conf
ACME=/var/www/steel-bounce-acme
SITE=/etc/nginx/sites-available/steel-bounce
PORT=5174

[ "$(id -u)" = 0 ] || konec "spusť to přes sudo: sudo bash vps/instaluj.sh IP_ADRESA"
ADRESA="${1:-$(cat "$NASTAVENI" 2>/dev/null || true)}"
[[ "$ADRESA" =~ ^[A-Za-z0-9.-]+$ ]] || konec "chybí IP adresa. Příklad: sudo bash vps/instaluj.sh 203.0.113.5"
ADRESA="${ADRESA,,}"; ADRESA="${ADRESA#www.}"
jeip() { [[ "$1" =~ ^[0-9.]+$ ]]; }
# Po přechodu na doménu zůstane hra dostupná i na staré IP adrese, aby si hráči mohli zálohovat postup
PREDTIM="$(cat "$NASTAVENI" 2>/dev/null || true)"
IP="$(cat "$STARA_IP" 2>/dev/null || true)"
if jeip "$ADRESA"; then IP=""; elif [ -n "$PREDTIM" ] && jeip "$PREDTIM"; then IP="$PREDTIM"; fi
CERT="/etc/letsencrypt/live/$ADRESA"
[[ "$SLOZKA" == /root* || "$SLOZKA" == /home/* ]] && konec "projekt musí být v /opt/steel-bounce, ne v $SLOZKA"

krok "Kontrola, jestli tu neběží něco jiného"
export DEBIAN_FRONTEND=noninteractive
KDO="$(ss -Htlnp 'sport = :80' | grep -v nginx || true)"
[ -z "$KDO" ] || konec "port 80 už používá jiný program: $KDO"
if ! jeip "$ADRESA"; then
  KDO="$(ss -Htlnp 'sport = :443' | grep -v nginx || true)"
  [ -z "$KDO" ] || konec "port 443 už používá jiný program: $KDO"
fi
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
# Běžící online bitvy se nechají dohrát. Kdo čekat nechce: HNED=1 před příkazem
if [ -z "${HNED:-}" ] && systemctl is-active --quiet steel-bounce; then
  bitev() { curl -fsS -m 5 -X POST -H 'content-type: application/json' -d '{}' "http://127.0.0.1:$PORT/api/online" 2>/dev/null | grep -oE '"battles":[0-9]+' | grep -oE '[0-9]+$' || echo 0; }
  for i in $(seq 90); do
    B="$(bitev)"; [ "$B" != 0 ] || break
    [ "$i" != 1 ] || echo "Čekám, až se dohraje (nejvýš 15 minut). Běžící bitvy: $B. Nechcete čekat? Ctrl+C a pak: sudo HNED=1 bash $0"
    sleep 10
  done
fi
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
Environment=NODE_ENV=production HOST=127.0.0.1 PORT=$PORT PATH=$NODE/bin:/usr/bin:/bin DATA_DIR=/var/lib/steel-bounce
# účty hráčů a jejich zálohy; složku vytvoří systemd a čte ji jen server hry
StateDirectory=steel-bounce
StateDirectoryMode=0700
ExecStart=$NODE/bin/node --disable-warning=ExperimentalWarning $SLOZKA/node_modules/tsx/dist/cli.mjs server.ts
Restart=always
RestartSec=3
Nice=-10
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
mkdir -p "$ACME"
[ -f "$SITE" ] && cp "$SITE" "$SITE.zaloha"
[ -f "$SPOLECNE" ] && cp "$SPOLECNE" "$SPOLECNE.zaloha"
cat > "$SPOLECNE" <<NGINX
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
# Účty hráčů
location ^~ /api/ {
    client_max_body_size 64k;
    proxy_pass http://127.0.0.1:$PORT;
    proxy_http_version 1.1;
    proxy_set_header Host \$host;
    proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto \$scheme;
}

# Sestavené soubory mají v názvu otisk, takže se můžou pamatovat dlouho; stránka samotná ne
location ^~ /assets/ { expires 30d; try_files \$uri =404; }
location / { add_header Cache-Control "no-cache"; try_files \$uri \$uri/ /index.html; }
NGINX

# Bez certifikátu: hra na http. S certifikátem: http i www přesměruje na https://DOMENA
napis_web() {
  local mapa='map $http_upgrade $steel_bounce_connection { default upgrade; '"''"' close; }'
  local overeni="location ^~ /.well-known/acme-challenge/ { root $ACME; }"
  {
    echo "$mapa"
    if [ -f "$CERT/fullchain.pem" ]; then
      echo "server { listen 80; server_name $ADRESA www.$ADRESA; $overeni location / { return 301 https://$ADRESA\$request_uri; } }"
      local ssl="listen 443 ssl; ssl_certificate $CERT/fullchain.pem; ssl_certificate_key $CERT/privkey.pem; ssl_protocols TLSv1.2 TLSv1.3;"
      echo "server { $ssl server_name www.$ADRESA; return 301 https://$ADRESA\$request_uri; }"
      echo "server { $ssl server_name $ADRESA; include $SPOLECNE; }"
      [ -z "$IP" ] || echo "server { listen 80; server_name $IP; include $SPOLECNE; }"
    else
      local jmena="$ADRESA"; jeip "$ADRESA" || jmena="$ADRESA www.$ADRESA $IP"
      echo "server { listen 80; server_name $jmena; $overeni include $SPOLECNE; }"
    fi
  } > "$SITE"
  ln -sfn "$SITE" /etc/nginx/sites-enabled/steel-bounce
  if ! nginx -t; then
    if [ -f "$SITE.zaloha" ]; then
      cp "$SITE.zaloha" "$SITE"; [ -f "$SPOLECNE.zaloha" ] && cp "$SPOLECNE.zaloha" "$SPOLECNE"
      nginx -t >/dev/null 2>&1 && konec "nastavení nginx má chybu, vrátil jsem předchozí, hra běží dál jako dřív"
    fi
    rm -f /etc/nginx/sites-enabled/steel-bounce; konec "nastavení nginx má chybu, vypnul jsem ho, ostatní weby běží dál"
  fi
  systemctl reload-or-restart nginx
}
systemctl enable nginx
napis_web
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  ufw allow 80/tcp; jeip "$ADRESA" || ufw allow 443/tcp
fi
echo "$ADRESA" > "$NASTAVENI"
if [ -n "$IP" ]; then echo "$IP" > "$STARA_IP"; else rm -f "$STARA_IP"; fi

# Certifikát chybí, nebo v něm chybí www, které už mezitím funguje
chybi_certifikat() {
  jeip "$ADRESA" && return 1
  [ -f "$CERT/fullchain.pem" ] || return 0
  getent ahostsv4 "www.$ADRESA" >/dev/null || return 1
  ! openssl x509 -in "$CERT/fullchain.pem" -noout -checkhost "www.$ADRESA" | grep -q "does match"
}
if chybi_certifikat; then
  krok "HTTPS certifikát"
  JMENA=(-d "$ADRESA")
  getent ahostsv4 "$ADRESA" >/dev/null || konec "doména $ADRESA zatím nikam nemíří. Počkej, až se projeví DNS, a spusť to znovu"
  if getent ahostsv4 "www.$ADRESA" >/dev/null; then JMENA+=(-d "www.$ADRESA"); fi
  apt-get install -y -qq certbot >/dev/null
  # Bez e-mailu; obnovu dělá časovač, který se nainstaluje s certbotem
  certbot certonly --webroot -w "$ACME" --cert-name "$ADRESA" "${JMENA[@]}" --non-interactive --expand --agree-tos \
    --register-unsafely-without-email --deploy-hook "systemctl reload nginx" \
    || konec "certifikát se nepodařilo získat, hra běží dál jako předtím. Pošli mi výpis výš"
  napis_web
fi

krok "Kontrola"
for _ in $(seq 30); do curl -fsS "http://127.0.0.1:$PORT/health" >/dev/null 2>&1 && break; sleep 1; done
if ! curl -fsS "http://127.0.0.1:$PORT/health" >/dev/null; then
  journalctl -u steel-bounce -n 20 --no-pager || true
  konec "server pro online hru se nerozběhl"
fi
P=http; grep -q "listen 443" "$SITE" && P=https
PORTW=80; [ "$P" = http ] || PORTW=443
ukazuje() { curl -fsS --resolve "$ADRESA:$PORTW:127.0.0.1" "$P://$ADRESA/" | grep -i "<html" >/dev/null; }
# Nginx si nové nastavení bere s malým zpožděním
for _ in $(seq 10); do ukazuje 2>/dev/null && break; sleep 1; done
ukazuje || konec "nginx hru neukazuje"
echo; echo "HOTOVO. Hra běží na $P://$ADRESA/"
[ -z "$IP" ] || echo "Na staré adrese http://$IP/ běží dál taky, aby si hráči mohli stáhnout zálohu postupu."
