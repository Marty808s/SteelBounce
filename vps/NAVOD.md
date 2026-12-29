# Steel Bounce na VPS (Ubuntu)

První instalace, na VPS zadejte postupně (místo IP_ADRESA napište adresu svého VPS):

    sudo apt update && sudo apt install -y git
    sudo git clone https://github.com/Marty808s/SteelBounce.git /opt/steel-bounce
    sudo bash /opt/steel-bounce/vps/instaluj.sh IP_ADRESA

Nová verze (po nahrání na GitHub):

    sudo bash /opt/steel-bounce/vps/aktualizuj.sh

Stav a výpis serveru pro online hru:

    systemctl status steel-bounce
    sudo journalctl -u steel-bounce -n 50

Soubor `nginx_steel-vounce` a `deploy.js` se při tomhle postupu nepoužívají.
