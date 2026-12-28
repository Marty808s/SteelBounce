// Denní doba a počasí: upraví vzhled mapy (`look`) a pravidla (viditelnost, přilnavost). Mapa sama se nemění.
export const CONDITIONS = {
  clear: { name: 'Jasno', desc: 'Dobrá viditelnost, sucho.' },
  dusk: { name: 'Soumrak', desc: 'Nízké slunce a dlouhé stíny.', view: 0.95 },
  night: { name: 'Noc', desc: 'Tanky si svítí reflektory a na dálku nikdo nevidí. Vyplatí se plížit.', view: 0.62, lights: true },
  fog: { name: 'Mlha', desc: 'Vidět je jen na krátkou vzdálenost, rozhodují souboje zblízka.', view: 0.5 },
  storm: { name: 'Nečas', desc: 'Déšť, vánice nebo písečná bouře podle mapy. Terén klouže a hůř se míří.', view: 0.72, grip: 0.88, aim: 1.12 },
};
/** Vzduch pro kvalitu Ultra: přízemní mlha, síla slunečních paprsků a stíny mraků */
export function airOf(def, field) {
  const c = def.condition || 'clear', L = def.look, base = { clear: [0.001, 0.12, 0.3], dusk: [0.0034, 0.2, 0.2], night: [0.003, 0.12, 0], fog: [0, 0.06, 0], storm: [0.002, 0.03, 0] }[c];
  const h = [...field.h].filter((_, i) => i % 37 === 0).sort((a, b) => a - b), k = def.id === 'pevnost' ? 0.45 : def.id === 'mesto' ? 0.45 : 1;
  return { mist: base[0] * k, y: field.water ?? h[h.length * 0.2 | 0], h: 5.5, shaft: base[1], cloud: L.sky.cloud > 0.15 ? base[2] : 0 };
}
export const CONDITION_IDS = Object.keys(CONDITIONS);
/** 'random' vybere náhodně, jasno má dvojnásobnou šanci. */
export function pickCondition(choice, rnd = Math.random()) {
  if (CONDITIONS[choice]) return choice; const bag = ['clear', ...CONDITION_IDS]; return bag[Math.min(bag.length - 1, Math.floor(rnd * bag.length))];
}

const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const mix = (a, b, k) => `#${hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;

/** Vrátí novou definici mapy s upraveným vzhledem. */
export function applyCondition(def, id) {
  const c = CONDITIONS[id]; if (!c || id === 'clear') return { ...def, condition: 'clear' };
  const L = structuredClone(def.look), tint = (sky, k) => { L.sky.top = mix(L.sky.top, sky[0], k); L.sky.horizon = mix(L.sky.horizon, sky[1], k); L.sky.ground = mix(L.sky.ground, sky[2], k); };
  if (id === 'dusk') {
    tint(['#3a4a78', '#f0a468', '#5a4a44'], 0.8); L.sun = { ...L.sun, elev: 9, color: '#ffb070', intensity: L.sun.intensity * 0.95 }; L.fog = { color: mix(L.fog.color, '#d0a184', 0.6), density: L.fog.density * 1.15 }; L.envIntensity *= 1.45; L.sky.cloud = 0.55;
  } else if (id === 'night') {
    tint(['#0a1226', '#1d2b45', '#0c1018'], 0.97); L.sun = { ...L.sun, elev: 42, color: '#a9c2ff', intensity: 1.25 }; L.fog = { color: '#141e30', density: L.fog.density * 1.7 }; L.envIntensity = 1.5; L.exposure *= 1.15; L.sky.cloud = 0.3; L.night = true;
  } else if (id === 'fog') {
    const g = L.snow ? '#d6dde2' : def.id === 'pevnost' ? '#d9c9ae' : '#b9c1c4'; tint([g, g, g], 0.92); L.sun = { ...L.sun, intensity: L.sun.intensity * 0.28 }; L.fog = { color: g, density: 0.0125 }; L.envIntensity *= 0.95; L.sky.cloud = 0;
  } else if (id === 'storm') {
    const kind = def.id === 'pevnost' ? 'sand' : L.snow ? 'snow' : 'rain', g = { sand: '#b9854f', snow: '#aeb8c2', rain: '#6f7a82' }[kind];
    tint([mix(g, '#000000', 0.3), g, mix(g, '#000000', 0.35)], 0.9); L.sun = { ...L.sun, intensity: L.sun.intensity * (kind === 'rain' ? 0.22 : 0.3) }; L.fog = { color: g, density: kind === 'rain' ? 0.0062 : 0.0088 }; L.envIntensity *= kind === 'rain' ? 1.05 : 0.85; L.sky.cloud = kind === 'rain' ? 1 : 0.2; L.fall = kind; if (kind === 'rain') { L.wet = true; L.exposure *= 1.22; }
  }
  return { ...def, look: L, condition: id };
}
