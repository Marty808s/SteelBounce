// Hlášky posádky (zatím jen text). Každá událost má několik variant, priorita rozhoduje, co se ozve dřív.
export const SPEAKER = { commander: 'Velitel', gunner: 'Střelec', driver: 'Řidič', loader: 'Nabíječ', radio: 'Radista' };
export const LINES = {
  kill: { who: 'commander', p: 4, text: ['Je hotový, hledejte další cíl.', 'Vyřazen! Dobrá práce.', 'O jednoho míň.'] },
  low: { who: 'commander', p: 5, text: ['Moc toho už nevydržíme, do krytu!', 'Ještě jeden zásah a je konec!'] },
  track: { who: 'driver', p: 5, text: ['Jsme bez pásu!', 'Pás je pryč, stojíme!'] },
  engine: { who: 'driver', p: 5, text: ['Hoří motor!', 'Motor nemá sílu!'] },
  gun: { who: 'loader', p: 5, text: ['Dělo je poškozené!', 'Dělo netrefí ani vrata!'] },
  spot: { who: 'radio', p: 2, text: ['Vidím nepřítele!', 'Nepřítel na dohled!'] },
  ally: { who: 'radio', p: 3, text: ['Přišli jsme o spojence.', 'Jeden z našich se neozývá.'] },
  follow: { who: 'ally', p: 4, text: ['Rozumím, jedeme k vám.', 'Držíme se za vámi.'] },
  attack: { who: 'ally', p: 4, text: ['Rozumím, útočíme!', 'Jdeme na něj!'] },
  hold: { who: 'ally', p: 4, text: ['Rozumím, držíme místo.', 'Tudy neprojdou.'] },
  free: { who: 'ally', p: 4, text: ['Rozumím, jednáme podle sebe.'] },
  wave: { who: 'radio', p: 4, text: ['Blíží se další vlna!', 'Už jsou tu zase!'] },
  clear: { who: 'loader', p: 4, text: ['Máme chvilku klidu, doplňuju střely.', 'Klid. Mechanici už opravují.'] },
  reinforce: { who: 'radio', p: 4, text: ['Soupeř dostal posily!', 'Jedou další, hlaste polohu!'] },
  escaped: { who: 'radio', p: 5, text: ['Jeden nám ujel!'] },
  giant: { who: 'commander', p: 6, text: ['Proboha, co je tohle? Miřte na boky!'] },
};
