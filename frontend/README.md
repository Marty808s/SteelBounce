<img src="src/assets/logo/steel-bounce.svg" alt="Steel Bounce" width="480">

# Steel Bounce

3D tanková akční hra do prohlížeče. Three.js, JavaScript, Vite.

## Spuštění

Je potřeba [Node.js](https://nodejs.org) 22.12 nebo novější.

**Windows:** v hlavní složce projektu dvakrát klikněte na `Spustit hru.bat`. Při prvním spuštění si stáhne součásti, potom spustí server a otevře hru v prohlížeči.

Jinak v příkazové řádce:

```
npm install
npm run dev
```

Otevřete adresu, kterou příkaz vypíše (obvykle http://localhost:5173), v Google Chrome.

| Příkaz | Účel |
|---|---|
| `npm run dev` | vývojový server |
| `npm run build` | sestavení do `dist/` |
| `npm run preview` | náhled sestavené hry |
| `npm test` | automatické testy simulace |

## Ovládání

| Vstup | Akce |
|---|---|
| W / S | jízda vpřed / vzad |
| A / D | otáčení vlevo / vpravo |
| Myš | kamera, věž a dělo |
| Levé tlačítko | střelba |
| Kolečko | přiblížení, dál až do zaměřovače |
| Shift nebo pravé tlačítko | zaměřovač, u dělostřelectva pohled shora |
| Mezerník | brzda |
| 1 / 2 | průbojná / tříštivá střela |
| F | kouřový granát, dva na bitvu |
| R | okamžitá oprava pásu, motoru a děla (jednou za 30 s, životy nepřidává) |
| T, pak 1 až 6 | online: rychlá zpráva (první tři vidí jen váš tým a spojenci řízení počítačem je poslechnou) |
| Tab (držet) | tabulka hráčů: zničené tanky, poškození a online i ping |
| Esc | pauza |

## Továrna a ekonomika

- Pět národů po deseti tancích, v každém lajny pro lehké, střední a těžké tanky, stíhače a dělostřelectvo.
- Zkušenosti zvedají úroveň tanku (1 až 5). Neutrácejí se.
- Úroveň odemyká vylepšení (2, 3 a 5) a další tank ve větvi (4). Pole `alt` v konfiguraci je druhý rodič, stačí kterýkoli z obou.
- Odemčené věci se kupují za ocel. Odměny, ceny a prahy jsou v `src/progress/Profile.js`, účinky vylepšení v `src/progress/upgrades.js`.
- Strom v továrně se skládá sám z dat o tancích (`src/ui/factoryTree.js`): sloupec je série, řádek linie. Nový tank stačí přidat do konfigurace.
- Rychlá hra online spojuje jen tanky stejné série, hlídá to server.
- Postup je uložený v prohlížeči (localStorage), pro každou adresu hry zvlášť.

## Režimy, střely a poškození

- **Základna:** kruh uprostřed mapy (`base` v souboru mapy, pravidla v `src/game/Base.js`) se otevře po 40 s. Kdo v něm nasbírá 100 bodů, vyhrál. **Zničení:** bez základny.
- **Části tanku:** zásah může přetrhnout pás, poškodit motor nebo dělo (`MODULES` v `TankSim.js`, pravděpodobnosti v `Match.#hitModules`).
- **Samooprava:** pás 20 s, motor a dělo 30 s (`MODULES`), klávesa R hned.
- **Počasí a denní doba:** `src/environment/conditions.js`.
- **Výcvik:** kroky v `src/game/Training.js`. **Záběr na střelce:** `src/camera/KillCam.js`.
- **Střely:** `SHELLS` v `TankSim.js`.
- **Úkoly a medaile:** `src/progress/missions.js`. **Kamufláže:** `src/progress/camos.js`. **Záloha postupu:** `src/progress/backup.js`.

## Chrom a prémiové tanky

Prémiové tanky jsou v `src/tank/configs/premium.js`, obchod v `src/progress/shop.js`. **Platby nejsou zapojené.** Hra běží ve zkušebním režimu (`TEST_MODE = true`), který chrom rozdává zdarma; před vydáním ho vypněte. Chrom za skutečné peníze musí být uložený na serveru, protože data v prohlížeči si může každý přepsat. Co je potřeba dodělat, je popsané na začátku `shop.js`.

## Režimy, kampaň a soupeři

- **Režimy:** `src/game/Rules.js` (přežití, obrana, obr a cíle misí). Obyčejná základna a zničení jsou přímo v `Match.js`.
- **Kampaň:** seznam misí v `src/game/campaign.js`; nová mise je jeden záznam v poli.
- **Povahy soupeřů:** `ROLES` v `src/ai/AIController.js` (úderník, obchvat, záloha, opora, hlídač).
- **Povely spojencům:** Q ke mně, E útok, C držte místo; stejná klávesa podruhé povel zruší.
- **Hlášky posádky:** `src/ui/crew.js`. **Hudba:** `menu_music` v `tools/make-sounds.py`. Obojí jde vypnout v Nastavení.
- **Měny:** v kódu zůstaly původní názvy `credits` (ocel) a `gold` (chrom), aby hráči nepřišli o uložený postup.

## Grafika

Čtyři úrovně v `src/utils/quality.js`:

- **Nízká, Střední, Vysoká:** Střední a Vysoká si pamatují koleje a krátery (`src/environment/Trace.js`), Vysoká přidává záři a jemné stíny.
- **Ultra:** pro silné karty. Povrchy s hloubkou (zem, zdi), sluneční paprsky, mlha v údolí, stíny mraků, odrazy na vodě, rozmazání pohybu, hloubka ostrosti a tlakové vlny (`src/utils/Post.js`).

Záři i rozmazání jdou vypnout v Nastavení. Povrch země kreslí `src/utils/groundTiles.js`, svary a nářadí na tancích přidává `src/tank/dress.js`, stopy po zásazích `TankView.mark`, kouř z komínů a ptáky `src/environment/Life.js`.

## Jazyky

Čeština, slovenština, angličtina, němčina a polština. Hra vybere první jazyk z nastavení prohlížeče, který umí, jinak angličtinu; v Nastavení jde změnit. Texty jsou v `src/i18n/ui.js`, popisy tanků v `src/i18n/tanks.js`. Nový jazyk je řádek v `LANGS` (`src/i18n.js`) a sloupec v obou souborech, úplnost hlídá `npm test`.

## Struktura

```
src/
  main.js          vstupní bod
  game/            Match (pravidla), Game (smyčka), vstup, nastavení, scéna menu
  tank/            TankSim (fyzika), TankView (vzhled), configs/, models/, kit.js, runningGear.js
  camera/          kamera za tankem a zaměřovač
  physics/         kolize a paprsky
  environment/     terén, obloha, vegetace, budovy, efekty, maps/
  ai/              chování protivníků, hledání cesty
  ui/              nabídky, HUD, topografická mapa, styly
  audio/           přehrávání zvuků, prostor a motory
  progress/        továrna, úrovně, měny, vylepšení
  multiplayer/     relace a síťový protokol
  utils/           matematika, textury, kvalita grafiky
tests/             testy simulace
```

Simulace (`Match`, `TankSim`, AI, mapová data) nezávisí na grafice a běží i v Node.js.

## Logo

`src/assets/logo/`: nápis do menu, hlavní obrázek na načítací obrazovku a ikona. Vyrábí je `tools/make-logo.py` z předloh v `tools/logo/`.

## Přidání tanku

1. `src/tank/configs/`, nejkratší zápis nabízí `define()` (viz `nemecko.js`): národ, stupeň, rodič a cena v továrně, rozměry, rychlost, dělo, pancíř, zvuk.
2. `src/tank/models/novy.js`: funkce `build(kit)` a barvy `paint`.
3. Zapsat do `src/tank/TankRegistry.js` a `src/tank/models/index.js`.
4. Obrázek do továrny vyrobí `python3 tools/make-thumbs.py` (při spuštěném `npm run dev`). Bez něj se tank vyfotí až ve hře.

## Podrobnost modelů

Tanky mají navíc drobnosti, které se kreslí jen zblízka (`TankView.lod`); jak daleko, určuje `detail` v `src/utils/quality.js`. Přidávají je tři místa: `kit.fine()` u běžných dílů (šrouby, závěsy, skla), `src/tank/detail.js` (vybavení podle národa, místa si hledá na povrchu modelu) a `dress.js` (svary a nářadí). Vzor ručně propracovaného tanku je `models/eber.js`. Pole `own: true` u modelu vypne automatické vybavení.

## Zvuky

Nahrávky jsou v `src/assets/audio` a vyrábí je `python3 tools/make-sounds.py`. Vlastní nahrávku stačí uložit pod stejným jménem (mp3, ogg nebo wav) a původní soubor smazat. Varianty se číslují: `boom1`, `boom2`.

## Mapy

Zelené údolí, Rudá pevnost, Zamrzlé jezero (po ledě se klouže) Ocelov (město s činžáky), Severní přístav (mola, lodě a kontejnery; přes hranu nábřeží se spadnout nedá) a Tichý hvozd (borový les, paseky, bažiny a pila).

## Přidání mapy

Soubor v `src/environment/maps/` popisuje výškovou funkci, cesty, objekty, lesy, výchozí
pozice a barvy. Zapište ho do `maps/index.js`. `npm test` ověří, že ke všem pozicím vede cesta.
Zimu zapíná `ice` (výška zamrzlé hladiny), `look.snow` (sníh na střechách a stromech) a `look.snowfall`.

## Ničení

Pravidla jsou v `src/environment/objectDefs.js`: `breakable` a `pieces` (rychlost potřebná k proražení, těžší tank potřebuje menší), `collapse` (výdrž budovy), `fall` (strážní věž a komín se skácí). Radnici, tovární haly, tramvaj, kostel, bunkr, hradby, hangár, kontejnery, zátarasy a skály zničit nejde.

## Multiplayer

- **Rychlá hra** hledá místnost pro zvolený počet hráčů (1 v 1 až 4 v 4). Když se do 30 s nesejdou lidé, volná místa doplní tanky řízené počítačem.
- **Místnost s kamarády** má pětimístný kód a odkaz `?mistnost=KÓD`. Zakladatel volí mapu, počet hráčů, tým proti týmu nebo společně proti počítači, obtížnost a co s volnými místy. Bitvu spouští sám.
- Esc otevře menu přes běžící bitvu. Hra se nezastaví, tank jen stojí.
- Po bitvě se hráči vracejí do stejné místnosti na odvetu. Při výpadku spojení má hráč 20 s na návrat.

Server je v `../backend` (Colyseus). Počítá celou bitvu stejným `Match` jako prohlížeč, `src/multiplayer/Sync.js` vyhlazuje pohyb a předpovídá vlastní tank. Pravidla místností jsou v `../backend/rooms/BattleRoom.ts`.

## Proč ne Rapier

Tank je arkádový a drží se terénu, tuhá tělesa tedy nejsou potřeba. Vlastní kolize jsou
menší a stejně fungují v prohlížeči i na serveru.

## Účty

Přihlášení je dobrovolné, bez účtu se postup ukládá v prohlížeči. S účtem ho drží server (`backend/accounts`): nákupy i odměny
počítá stejný `Profile.js` jako ve hře, prohlížeč jen říká, co chce hráč udělat. Online bitvy hodnotí server podle vlastních čísel,
u bitev s počítačem hlídá, jestli výsledek jde za danou dobu stihnout. E-maily se nesbírají, zapomenuté heslo řeší záchranný kód.
Databáze je jeden soubor SQLite, při vývoji v `backend/data`. Potřebuje Node.js 22.13 nebo novější, jinak hra běží bez přihlášení.
Testy serveru: `npm test -w backend`.
