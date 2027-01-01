// UT-66 Condor: velká litá věž s protáhlým čelem na vysoké korbě, pozorovací kopule s vlastním kulometem a dlouhé dělo s válcem uprostřed hlavně.
import * as THREE from 'three';
import { box, cyl, ring, tube, prism, loft, at, mirror, superellipse, C } from '../kit.js';
import { gear, fenders } from './shared.js';
const H = 'hull', T = 'turret', G = 'gun', B = 'barrel', D = 57.2958, DECK = 1.62;
/** Hladký obrys odlitku z několika bodů pravé poloviny (x, z) zepředu dozadu */
const cast = (half, n = 26) => { const c = new THREE.CatmullRomCurve3(half.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'); return mirror(Array.from({ length: n + 1 }, (_, i) => { const p = c.getPoint(i / n); return [i === 0 || i === n ? 0 : Math.max(0.002, p.x), p.z]; })); };
// obrys věže v nejširším místě: úzký nos, plynule široká ramena a dlouhý zúžený týl
const PLAN = [[0, 1.78], [0.36, 1.76], [0.55, 1.56], [0.82, 0.95], [1.14, 0.15], [1.25, -0.6], [1.14, -1.35], [0.93, -1.92], [0.62, -2.12], [0, -2.16]];
/** Řez odlitkem: w šířka, f délka nosu, b délka týlu (násobky obrysu). Nos se směrem nahoru rychle zkracuje, střecha k němu klesá */
const shell = (y, w, f, b) => ({ y, pts: cast(PLAN.map(([x, z]) => [x * w, z > -0.3 ? (z + 0.3) * f - 0.3 : (z + 0.3) * b - 0.3])) });

export const condor = { paint: { seed: 663, style: 'blob', colors: ['#5c6140', '#4b5135', '#6e6b47'], mud: '#6a583e' }, build(k) {
  // ===== korba: rovné šikmé čelo, kolmé boky nad pásy a zvýšená motorová paluba =====
  k.paint(H, prism([[2.6, 0.46], [3.05, 0.66], [3.46, 1.02], [3.4, 1.1], [2.02, DECK], [-1.0, DECK], [-1.35, DECK + 0.07], [-3.2, DECK + 0.03], [-3.38, 1.42], [-3.3, 0.7], [-2.95, 0.46]], 2.16, 0.035));
  k.both((s) => k.paint(H, at(prism([[2.0, 1.16], [1.72, DECK - 0.02], [-3.0, DECK - 0.02], [-3.2, 1.16]], 0.16, 0.02), s * 1.13, 0, 0)));
  fenders(k, 1.44, 1.14, 0.7, -3.25, 2.95, 0.48);
  k.both((s) => {
    // schrány na blatnících a skříň čističe vzduchu s žebry
    for (const [z, l, h] of [[1.62, 0.92, 0.3], [0.62, 0.98, 0.34], [-2.5, 1.05, 0.34]]) k.toolbox(H, s * 1.5, 1.155, z, 0.5, h, l);
    k.paint(H, at(box(0.56, 0.44, 1.3, 0.05), s * 1.49, 1.38, -0.9)); for (let i = 0; i < 6; i++) k.paint(H, at(box(0.02, 0.3, 0.1, 0.006), s * 1.775, 1.38, -0.4 - i * 0.2)); k.metal(H, tube([[s * 1.42, 1.56, -1.46], [s * 1.36, 1.72, -1.62], [s * 1.12, 1.73, -1.78], [s * 0.98, 1.66, -1.84]], 0.07, 18, 12), C.dark);
    k.headlight(H, s * 0.94, 1.5, 2.42, 0.1, false); k.headlight(H, s * 0.72, 1.48, 2.44, 0.07, false); k.hook(H, s * 0.72, 0.86, 3.24); k.hook(H, s * 0.72, 0.84, -3.36, -1);
    k.grille(H, s * 0.52, DECK + 0.075, -1.95, 0.94, 0.86, 9); k.grille(H, s * 0.52, DECK + 0.07, -2.8, 0.94, 0.56, 6);
  });
  k.hatch(H, 0, DECK, 1.5, 0.27, { ry: 180 }); for (const [x, a] of [[-0.3, -24], [0, 0], [0.3, 24]]) k.periscope(H, x, DECK - 0.02, 1.9 - Math.abs(x) * 0.25, a);
  // záď: dvoje žaluziová vrata, kudy vychází horký vzduch
  k.both((s) => { k.metal(H, at(box(0.92, 0.5, 0.03), s * 0.5, 1.2, -3.37, 6), '#151513'); for (let i = 0; i < 7; i++) k.paint(H, at(box(0.9, 0.075, 0.03, 0.008), s * 0.5, 1.0 + i * 0.068, -3.4, 38)); k.paint(H, at(box(0.05, 0.54, 0.06, 0.01), s * 0.975, 1.2, -3.39, 6)); k.paint(H, at(box(0.05, 0.54, 0.06, 0.01), s * 0.03, 1.2, -3.39, 6)); });
  k.cable(H, [[-1.02, DECK + 0.03, 1.3], [-1.14, DECK + 0.03, 0.9], [-1.16, DECK + 0.03, -0.4], [-1.1, DECK + 0.08, -1.3]], 0.024);

  // ===== věž: jeden odlitek s protáhlým nosem =====
  k.paint(T, cyl(1.12, 1.12, 0.07, 'y', 44));
  k.paint(T, loft([shell(0.03, 0.86, 0.84, 0.86), shell(0.17, 0.97, 0.97, 0.97), shell(0.34, 1, 1, 1), shell(0.52, 0.96, 0.96, 0.98), shell(0.66, 0.88, 0.85, 0.94), shell(0.78, 0.77, 0.69, 0.87), shell(0.88, 0.62, 0.5, 0.74), shell(0.94, 0.42, 0.3, 0.52)], 0.9));
  // kopule velitele: vyšší odlitek s průzory a kulometem v čele, otáčí se samostatně
  const cx = -0.5, cz = -0.42, cy = 0.86; k.cupola(T, cx, cy, cz, 0.42, 0.34, 8);
  k.paint(T, loft([{ y: cy + 0.06, pts: superellipse(0.27, 0.3, 2.6, 24, cz + 0.36).map(([x, z]) => [x + cx, z]) }, { y: cy + 0.3, pts: superellipse(0.25, 0.27, 2.6, 24, cz + 0.33).map(([x, z]) => [x + cx, z]) }, { y: cy + 0.4, pts: superellipse(0.19, 0.2, 2.6, 24, cz + 0.27).map(([x, z]) => [x + cx, z]) }], 0.7));
  k.paint(T, at(cyl(0.085, 0.065, 0.16, 'z', 18), cx, cy + 0.22, cz + 0.7)); k.metal(T, at(cyl(0.033, 0.03, 0.42, 'z', 12), cx, cy + 0.22, cz + 0.95), C.dark); k.metal(T, at(cyl(0.021, 0.021, 0.62, 'z', 12), cx, cy + 0.22, cz + 1.3), C.dark); k.metal(T, at(cyl(0.032, 0.036, 0.1, 'z', 12), cx, cy + 0.22, cz + 1.6), C.dark);
  k.hatch(T, 0.45, 0.885, -0.5, 0.27, { ry: 90 }); k.periscope(T, -0.3, 0.8, 0.34); k.periscope(T, 0.32, 0.82, 0.2, 10);
  k.paint(T, at(cyl(0.19, 0.19, 0.09, 'y', 24), 0.32, 0.86, -1.5)); k.paint(T, at(new THREE.SphereGeometry(0.2, 24, 9, 0, 6.2832, 0, 1.35).scale(1, 0.5, 1), 0.32, 0.9, -1.5)); // hříbek větráku
  k.both((s) => {
    k.paint(T, at(cyl(0.13, 0.1, 0.2, 'x', 22), s * 1.02, 0.66, 0.12, 0, s < 0 ? 180 : 0)); k.add(T, 'glass', at(cyl(0.05, 0.05, 0.01, 'z', 16), s * 1.05, 0.66, 0.245), '#20333a'); // konce dálkoměru
    k.rail(T, [[s * 1.05, 0.56, 0.3], [s * 1.28, 0.58, 0.1], [s * 1.34, 0.58, -0.6], [s * 1.22, 0.58, -1.25], [s * 1.07, 0.56, -1.4]], 0.018); k.decal(T, s * 1.245, 0.4, -0.62, s * 91, 4, 0.46);
    // koš na zádi
    k.rail(T, [[s * 1.0, 0.2, -1.66], [s * 1.02, 0.2, -2.1], [s * 0.86, 0.2, -2.52], [0, 0.2, -2.58]], 0.018); k.rail(T, [[s * 1.0, 0.56, -1.66], [s * 1.02, 0.56, -2.1], [s * 0.86, 0.56, -2.52], [0, 0.56, -2.58]], 0.018);
    for (const [x, z] of [[1.03, -2.1], [0.86, -2.52], [0.4, -2.57]]) k.metal(T, at(cyl(0.014, 0.014, 0.37, 'y', 8), s * x, 0.38, z), '#55564c'); k.antenna(T, s * 0.74, 0.72, -1.62, s > 0 ? 2.1 : 1.5);
  });
  k.metal(T, at(box(1.6, 0.02, 0.5, 0.005), 0, 0.2, -2.33), '#4d4e43'); k.roll(T, 0.3, 0.36, -2.36, 1.0, 0.14); k.metal(T, at(box(0.5, 0.26, 0.32, 0.05), -0.55, 0.34, -2.34), C.canvas);

  // ===== maska a dělo =====
  k.paint(G, loft([{ y: -0.3, pts: superellipse(0.48, 0.2, 3, 32, 0.1) }, { y: -0.2, pts: superellipse(0.6, 0.31, 3, 32, 0.1) }, { y: 0.18, pts: superellipse(0.6, 0.31, 3, 32, 0.1) }, { y: 0.3, pts: superellipse(0.46, 0.2, 3, 32, 0.1) }], 0.8)); k.paint(G, at(cyl(0.235, 0.165, 0.42, 'z', 30), 0, 0, 0.56));
  k.metal(G, at(cyl(0.05, 0.05, 0.05, 'z', 16), 0.4, 0.04, 0.4), C.dark); k.metal(G, at(cyl(0.02, 0.02, 0.16, 'z', 10), 0.4, 0.04, 0.48), '#151513'); k.metal(G, at(cyl(0.035, 0.035, 0.03, 'z', 16), -0.42, 0.06, 0.4), '#0a0a0a');
  k.barrel([[0.72, 0.125], [1.0, 0.115], [1.0, 0.103], [3.99, 0.077]], 28); k.barrel([[3.97, 0.09], [4.05, 0.09]], 28); k.bore(4.05, 0.053);
  // válec odsávače plynů, uložený trochu nad osou hlavně
  for (const [z0, r0, z1, r1] of [[2.06, 0.1, 2.13, 0.142], [2.13, 0.142, 2.72, 0.142], [2.72, 0.142, 2.79, 0.094]]) k.paint(B, at(cyl(r0, r1, z1 - z0, 'z', 30), 0, 0.022, (z0 + z1) / 2));
  k.fine(() => fine(k, cx, cy, cz));
  return gear({ x: 1.44, w: 0.68, p: 0.16, road: [0.335, [2.18, 1.36, 0.54, -0.28, -1.1, -1.92], 'double'], drive: [0.35, 0.76, -2.78], idler: [0.32, 0.72, 2.84, 'double'], ret: [0.1, 0.96, [1.75, 0.15, -1.45]] });
} };

function fine(k, cx, cy, cz) {
  // ochranné rámy světel, panty schrán, svar čela
  k.both((s) => {
    for (const o of [-0.2, 0.22]) k.metal(H, tube([[s * 0.84 + o, 1.38, 2.62], [s * 0.84 + o, 1.66, 2.58], [s * 0.84 + o, 1.66, 2.28], [s * 0.84 + o, 1.54, 2.2]], 0.014, 16, 7), '#4c4d42'); k.metal(H, at(cyl(0.014, 0.014, 0.42, 'x', 8), s * 0.85, 1.66, 2.5), '#4c4d42');
    k.paint(H, at(box(1.02, 0.02, 0.022, 0.006), s * 0.53, 1.44, 2.505, 20)); for (let i = 0; i < 7; i++) k.bolt(H, s * (0.12 + i * 0.145), 1.075, 3.47, [0, 0.5, 1], 0.02);
    for (let i = 0; i < 4; i++) k.metal(H, at(cyl(0.016, 0.016, 0.07, 'y', 9), s * 0.975, 1.0 + i * 0.13, -3.43), '#6a675e'); k.metal(H, tube([[s * 0.12, 1.14, -3.42], [s * 0.12, 1.14, -3.48], [s * 0.12, 1.28, -3.48], [s * 0.12, 1.28, -3.42]], 0.011, 12, 6));
    k.metal(H, at(cyl(0.075, 0.075, 0.018, 'y', 20), s * 0.7, DECK + 0.02, -0.98), '#3c3d33'); k.paint(H, at(box(0.11, 0.02, 0.02), s * 0.7, DECK + 0.038, -0.98));
    for (const z of [-0.3, -0.9, -1.5]) k.metal(H, at(ring(0.02, 0.006, 'x', 10), s * 1.785, 1.55, z)); k.paint(H, at(box(0.5, 0.02, 1.2, 0.006), s * 1.49, 1.605, -0.9));
    // licí švy, oka a šrouby věže
    for (const [x, z, a] of [[0.72, 0.62, 30], [0.86, -1.5, 100]]) k.paint(T, at(new THREE.TorusGeometry(0.075, 0.022, 8, 20, Math.PI), s * x, 0.7, z, 0, s * a));
    for (let i = 0; i < 9; i++) { const a = s * (0.5 + i * 0.27); k.bolt(T, Math.sin(a) * 1.11, 0.035, Math.cos(a) * 1.11, [Math.sin(a), 0.3, Math.cos(a)], 0.018); }
    for (let i = 0; i < 4; i++) k.metal(T, at(cyl(0.012, 0.012, 0.16, 'x', 8), s * (1.26 - (i === 3 ? 0.08 : 0)), 0.57, 0.05 - i * 0.42), '#55564c');
    for (const v of [-0.14, 0.14]) for (const [x, z] of [[0.3, 0.395], [0.44, 0.362]]) k.bolt(G, s * x, v, z, [0, 0, 1], 0.019);
  });
  // kopule: věnec šroubů, střílna kulometu, bedna na náboje
  for (let i = 0; i < 18; i++) { const a = i / 18 * 6.2832; k.bolt(T, cx + Math.sin(a) * 0.47, cy + 0.045, cz + Math.cos(a) * 0.47, [Math.sin(a) * 0.3, 1, Math.cos(a) * 0.3], 0.014); }
  for (let i = 0; i < 5; i++) k.metal(T, at(ring(0.033, 0.005, 'z', 12), cx, cy + 0.22, cz + 0.82 + i * 0.065), '#0f0f0e'); k.paint(T, at(ring(0.1, 0.014, 'z', 22), cx, cy + 0.22, cz + 0.63));
  // hlaveň: spáry válce a objímky
  for (const z of [2.13, 2.72]) k.metal(B, at(ring(0.143, 0.005, 'z', 32), 0, 0.022, z), '#2a2925'); k.metal(B, at(ring(0.105, 0.006, 'z', 28), 0, 0, 1.03), '#2a2925'); for (let i = 0; i < 8; i++) { const a = i * 0.785; k.bolt(G, Math.sin(a) * 0.215, Math.cos(a) * 0.215, 0.5, [Math.sin(a), Math.cos(a), 0.25], 0.016); }
  k.paint(G, at(box(0.78, 0.024, 0.24, 0.01), 0, 0.305, 0.09)); k.metal(H, at(cyl(0.055, 0.055, 0.2, 'z', 16), 0, 0.84, -3.44), '#3f3e38'); k.metal(H, at(ring(0.085, 0.026, 'x', 20), 0, 0.84, -3.56), '#45433c');
}
