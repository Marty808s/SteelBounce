// Kampaň: dvanáct misí. Každá má hlavní cíl a dva vedlejší; za každý je jedna hvězda.
// Soupeři se řídí silou tanku, který si hráč vezme, takže mise jdou hrát s čímkoli.
const hp = (n) => ({ text: 'Dokončete s aspoň {n} % životů', values: { n }, ok: (m) => m.player.hp / m.player.maxHp >= n / 100 });
const fast = (min) => ({ text: 'Stihněte to do {n} minut', values: { n: min }, ok: (m) => m.time <= min * 60 });
const kills = (n) => ({ text: 'Zničte sami aspoň {n} tanky', values: { n }, ok: (m) => m.player.stats.kills >= n });
const allies = () => ({ text: 'Neztraťte žádného spojence', ok: (m) => m.tanks.every((t) => t.team !== 0 || t.alive) });
const bounce = (n) => ({ text: 'Odrazte aspoň {n} střely', values: { n }, ok: (m) => m.player.stats.bounced >= n });
const pens = (n) => ({ text: 'Prorazte pancíř aspoň {n}×', values: { n }, ok: (m) => m.player.stats.pens >= n });
const parts = (n) => ({ text: 'Vyřaďte aspoň {n} části soupeřů', values: { n }, ok: (m) => m.player.stats.modules >= n });

export const CAMPAIGN = [
  { id: 'hlidka', name: 'První hlídka', map: 'udoli', weather: 'clear', mode: 'destroy', enemies: 3, allies: 2, difficulty: 'recruit', roles: ['assault', 'flank', 'support'], reward: 3000,
    story: 'Za řekou někdo prorazil plot a zmizel mezi domy. Velitelství chce vědět, kdo to byl.', task: 'Zničte průzkumnou skupinu.', bonus: [hp(50), kills(2)] },
  { id: 'brod', name: 'Brod', map: 'udoli', weather: 'dusk', mode: 'base', base: [26, 6], start: [-215, 62, 1.6], enemies: 4, allies: 2, difficulty: 'recruit', roles: ['guard', 'guard', 'assault', 'ambush'], post: 40, reward: 3500,
    story: 'Přes potok vede jediná pevná cesta. Kdo drží brod, drží celé údolí.', task: 'Obsaďte brod.', bonus: [fast(5), allies()] },
  { id: 'les', name: 'Ticho v lese', map: 'zima', weather: 'clear', mode: 'destroy', enemies: 4, allies: 2, difficulty: 'recruit', roles: ['ambush'], spawns: [[70, 120, -2.4], [100, -90, -1], [-30, -130, 0.3], [40, 160, -2.6]], reward: 4000,
    story: 'Dvě hlídky se z lesa nevrátily. Soupeř tam číhá a nechá vás přijet blízko.', task: 'Najděte a zničte číhající tanky.', bonus: [hp(40), bounce(2)] },
  { id: 'vesnice', name: 'Vesnice se nevzdá', map: 'udoli', weather: 'storm', mode: 'defend', base: [30, 8], enemies: 4, allies: 3, difficulty: 'recruit', time: 240, reward: 5000,
    story: 'Lidé ještě nestihli odejít. Bouře soupeře zpomalí, ale nezastaví.', task: 'Udržte vesnici čtyři minuty.', bonus: [kills(3), allies()] },
  { id: 'led', name: 'Přes led', map: 'zima', weather: 'fog', mode: 'raid', start: [-245, 20, 1.6], goal: [232, 0, 18], enemies: 5, allies: 1, difficulty: 'recruit', roles: ['guard', 'ambush', 'guard', 'ambush', 'flank'], spawns: [[20, 92, -1.6], [60, -100, -1.6], [150, 34, -1.6], [130, -60, -1.6], [200, 60, -2]], time: 360, reward: 5000,
    story: 'Na druhém břehu čeká odříznutá jednotka. Mlha vás skryje, když nepojedete rovnou na ně.', task: 'Projeďte na východní břeh.', bonus: [fast(3), hp(60)] },
  { id: 'brana', name: 'Rudá brána', map: 'pevnost', weather: 'clear', mode: 'base', base: [0, 0], enemies: 4, allies: 3, difficulty: 'recruit', roles: ['guard', 'guard', 'guard', 'assault', 'ambush'], post: 34, spawns: [[8, 10, -1.6], [-8, -12, -1.6], [10, -8, -1.6], [150, 10, -1.6], [90, 60, -1.6]], reward: 6500,
    story: 'Pevnost má čtyři brány a za každou zdí dělo. Zdi ale něco vydrží jen jednou.', task: 'Dobyjte nádvoří pevnosti.', bonus: [pens(5), allies()] },
  { id: 'boure', name: 'Oko bouře', map: 'pevnost', weather: 'storm', mode: 'survival', enemies: 3, allies: 2, difficulty: 'recruit', waves: 5, reward: 7000,
    story: 'Písek zasypal rádio i cestu zpátky. Do rána musíte vydržet sami.', task: 'Přežijte pět vln.', bonus: [hp(35), parts(3)] },
  { id: 'kolona', name: 'Kolona', map: 'mesto', weather: 'dusk', mode: 'convoy', start: [-60, -120, 1.2], convoy: ['grom', 'hagel', 'thunder', 'tempest'], path: [[246, -10], [110, -10], [40, -10], [-30, -10], [-100, -10], [-246, -12]], speed: 3.4, delay: 25, escape: 1, enemies: 2, allies: 2, difficulty: 'recruit', roles: ['assault', 'support'], spawns: [[215, -24, -1.6], [170, 60, -1.6]], time: 360, reward: 7500,
    story: 'Čtyři děla jedou hlavní třídou na západ. Jakmile projedou městem, už je nikdo nedožene.', task: 'Zastavte kolonu. Ujet smí nejvýš jedno dělo.', bonus: [kills(3), fast(3)] },
  { id: 'noc', name: 'Noc v Ocelově', map: 'mesto', weather: 'night', mode: 'defend', enemies: 5, allies: 3, difficulty: 'recruit', time: 270, reward: 9000,
    story: 'Továrna jede celou noc a její světla jsou vidět na kilometry. Soupeř je vidí taky.', task: 'Ubraňte náměstí do svítání.', bonus: [kills(3), hp(40)] },
  { id: 'baterie', name: 'Lov na děla', map: 'pevnost', weather: 'dusk', mode: 'hunt', targets: [{ tank: 'vulkan', at: [120, 78, -2] }, { tank: 'gewitter', at: [160, -46, -1.6] }, { tank: 'grom', at: [205, 40, -1.6] }], enemies: 3, allies: 2, difficulty: 'recruit', roles: ['guard', 'flank', 'ambush'], spawns: [[118, 60, -1.8], [220, 20, -1.6], [140, -20, -1.6]], time: 480, reward: 10000,
    story: 'Tři houfnice za hřebenem ostřelují všechno, co se pohne. Nestůjte dlouho na jednom místě.', task: 'Zničte tři děla baterie.', bonus: [fast(5), hp(40)] },
  { id: 'vanice', name: 'Poslední zima', map: 'zima', weather: 'storm', mode: 'base', enemies: 4, allies: 3, difficulty: 'veteran', roles: ['assault', 'flank', 'ambush', 'support', 'assault', 'flank'], reward: 12000,
    story: 'Soupeř stáhl k jezeru všechno, co mu zbylo. Vánice vymaže rozdíl mezi tím, kdo vidí, a kdo střílí první.', task: 'Obsaďte jezero, nebo zničte všechny.', bonus: [kills(3), bounce(3)] },
  { id: 'obr', name: 'Obr', map: 'mesto', weather: 'storm', mode: 'giant', enemies: 3, allies: 3, difficulty: 'recruit', reward: 20000,
    story: 'Z továrny vyjelo něco, co na výkresech nikdy nebylo. Čelo má silnější než cokoli, co jste kdy prorazili.', task: 'Zničte obra. Miřte na boky a záď.', bonus: [parts(3), allies()] },
];
/** Za hvězdu z vedlejšího cíle se platí tahle část odměny */
export const STAR_SHARE = 0.4;
export const FINALE_CAMO = 'steel';
export const getMissionDef = (id) => CAMPAIGN.find((m) => m.id === id);
/** Bitové pole: 1 = splněno, 2 a 4 = vedlejší cíle */
export const starsOf = (bits = 0) => (bits & 1) + ((bits >> 1) & 1) + ((bits >> 2) & 1);
export const evalStars = (def, match) => (match.state !== 'won' ? 0 : 1 | def.bonus.reduce((a, b, i) => a | (b.ok(match) ? 2 << i : 0), 0));
/** Nastavení zápasu pro Match */
export const matchOptions = (d) => ({ mode: d.mode, enemies: d.enemies, allies: d.allies, difficulty: d.difficulty, timeLimit: d.time ?? null, start: d.start || null, roles: d.roles || null, post: d.post || 0, ...(d.base ? { base: d.base } : {}), rules: { waves: d.waves, goal: d.goal, targets: d.targets, convoy: d.convoy, path: d.path, speed: d.speed, delay: d.delay, escape: d.escape, spawns: d.spawns } });
