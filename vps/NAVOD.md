# Steel Bounce na VPS (Ubuntu)

První instalace, na VPS zadejte postupně (místo IP_ADRESA napište adresu svého VPS):

    sudo apt update && sudo apt install -y git
    sudo git clone https://github.com/Marty808s/SteelBounce.git /opt/steel-bounce
    sudo bash /opt/steel-bounce/vps/instaluj.sh IP_ADRESA

Doména a HTTPS (až doména v DNS míří na IP adresu VPS, záznam A pro doménu i pro www):

    sudo bash /opt/steel-bounce/vps/instaluj.sh steelbounce.com

Skript si vyžádá bezplatný certifikát od Let's Encrypt (spuštěním souhlasíte s jeho podmínkami) a ten se
sám obnovuje. Adresa s www i http přesměruje na https://steelbounce.com. Hra zůstane i na staré adrese
http://IP_ADRESA, protože postup je uložený v prohlížeči zvlášť pro každou adresu: na staré adrese si hráč
stáhne zálohu a na nové ji nahraje.

Nová verze (po nahrání na GitHub), doména i HTTPS zůstanou:

    sudo bash /opt/steel-bounce/vps/aktualizuj.sh

Stav a výpis serveru pro online hru:

    systemctl status steel-bounce
    sudo journalctl -u steel-bounce -n 50

Kolik hráčů server utáhne (umělí hráči na zkušebním portu, asi 6 minut, nejlépe když zrovna nikdo nehraje):

    sudo bash /opt/steel-bounce/vps/zatez.sh

Soubor `nginx_steel-vounce` a `deploy.js` se při tomhle postupu nepoužívají.
