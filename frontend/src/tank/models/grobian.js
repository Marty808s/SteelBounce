// GW 38 Grobian: útočný moždíř na podvozku Ebera. Hranatá nástavba se šikmým čelem z jedné desky, kulový závěs s krátkou tlustou hlavní a jeřábek na granáty.
import * as THREE from 'three';
import { box, cyl, ring, tube, loft, at, C } from '../kit.js';
import { mgBall, visor } from './shared.js';
import { chassis, chassisDetail, running, rope, clip, groove } from './eber.js';
const H = 'hull', T = 'turret', G = 'gun', B = 'barrel', D = 57.2958;
const TOP = 1.78, ROOF = 2.78, LOW = 1.1, FACE = 3.79, S45 = Math.SQRT1_2; // strop vany, střecha nástavby, spodek čelní desky; čelo leží v rovině y + z = FACE
const Y0 = 1.95; // výška čepu děla
/** Bod na čelní desce: u do strany, y výška, d kolmo ven. Vrací i sklon pro `at` */
const on = (u, y, d = 0) => [u, y + d * S45, FACE - y + d * S45, -45];
/** Polovina šířky nástavby ve výšce y */
const half = (y) => (y <= TOP ? 1.65 : 1.65 - (y - TOP) * 0.35);

export const grobian = { own: true, paint: { seed: 407, style: 'blob', colors: ['#a08c58', '#5a6140', '#75492f'], mud: '#6b5840' }, build(k) {
  chassis(k, TOP, [[2.56, 1.2], [1.98, TOP]], [[2.55, 1.17], [1.96, TOP - 0.005]], false);
  // ===== nástavba: kolmý spodek drží tvar vany, nad ní se boky i záď sklánějí dovnitř =====
  const r = half(ROOF); k.paint(H, loft([{ y: TOP - 0.01, pts: [[-1.65, 1.94], [1.65, 1.94], [1.65, -1.2], [-1.65, -1.2]] }, { y: ROOF, pts: [[-r, 0.94], [r, 0.94], [r, -0.94], [-r, -0.94]] }], 0.2));
  // čelo: jediná silná deska přes celou šířku, vsazená mezi boky
  { const s = new THREE.Shape([[-1.69, 0], [1.69, 0], [1.69, (TOP - LOW) / S45], [r + 0.04, (ROOF + 0.02 - LOW) / S45], [-r - 0.04, (ROOF + 0.02 - LOW) / S45], [-1.69, (TOP - LOW) / S45]].map((p) => new THREE.Vector2(...p)));
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.13, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.014, bevelOffset: -0.014, bevelSegments: 1, steps: 1 }); k.paint(H, at(g.translate(0, 0, -0.144), ...on(0, LOW))); }
  for (const s of [-1, 1]) k.paint(H, at(box(1.12, 0.3, 0.07, 0.014), s * 0.68, 1.2, 2.7, -58)); // dva pásy přes spoj desky s přídí
  k.paint(H, at(box(r * 2 - 0.02, 0.035, 1.84, 0.01), 0, ROOF + 0.012, -0.02)); // stropní deska
  // kulový závěs: litý prstenec v čele
  k.paint(H, at(cyl(0.74, 0.69, 0.07, 'z', 44), ...on(0, Y0, 0.03))); k.paint(H, at(cyl(0.67, 0.6, 0.07, 'z', 44), ...on(0, Y0, 0.09)));
  mgBall(k, -1.16, 1.62, 2.17, 0.15); visor(k, 1.16, 1.6, FACE - 1.6 + 0.02, -45, 0.4);
  k.paint(H, at(box(0.3, 0.24, 0.07, 0.03), ...on(0.95, 2.34, 0.02))); k.metal(H, at(box(0.13, 0.085, 0.02), ...on(0.95, 2.34, 0.06)), '#080808'); // okénko zaměřovače
  k.headlight(H, 1.42, 1.34, 2.72, 0.1, false);
  // ===== střecha =====
  k.paint(H, at(box(0.98, 0.05, 0.72, 0.012), 0.1, ROOF + 0.045, -0.46)); // dvoudílný poklop, kterým se spouštějí granáty
  k.metal(H, at(box(0.95, 0.012, 0.016), 0.1, ROOF + 0.072, -0.46), '#191814');
  k.periscope(H, 0.82, ROOF + 0.02, 0.5); k.hatch(H, -0.82, ROOF + 0.02, 0.2, 0.2, { ry: 90 });
  for (const [x, z] of [[0, 0.42], [0.95, -0.62]]) { k.paint(H, at(cyl(0.17, 0.17, 0.03, 'y', 26), x, ROOF + 0.04, z)); k.paint(H, at(new THREE.SphereGeometry(0.155, 24, 9, 0, 6.2832, 0, 1.3).scale(1, 0.55, 1), x, ROOF + 0.045, z)); }
  k.antenna(H, 1.05, ROOF, -0.84, 1.9); crane(k);
  // ===== záď nástavby: kulatý průlez =====
  const back = (y) => -1.2 + (y - TOP) * 0.26; k.paint(H, at(cyl(0.33, 0.33, 0.07, 'z', 34), 0.1, 2.26, back(2.26) - 0.02, 14.6)); k.paint(H, at(cyl(0.27, 0.27, 0.05, 'z', 34), 0.1, 2.26, back(2.26) - 0.065, 14.6)); k.metal(H, at(cyl(0.03, 0.03, 0.34, 'x', 12), 0.1, 2.6, back(2.6) - 0.03));
  k.both((s) => { k.toolbox(H, s * 1.1, TOP + 0.02, -2.95, 0.5, 0.2, 0.2); k.smoke(H, s * 1.2, ROOF - 0.05, 0.62, s * 55, 2); });
  k.spareLinks(H, 1.5, 2.2, -0.55, 4, 0.42, { ry: 90, rx: -19 }); k.decal(H, half(2.25) + 0.012, 2.25, 0.62, 90, 19, 0.46); k.decal(H, -half(2.25) - 0.012, 2.25, 0.5, -90, 19, 0.46);
  k.fine(() => detail(k, r, back));
  // ===== dělo: koule, litý límec a krátká tlustá hlaveň =====
  k.metal(T, at(cyl(0.3, 0.34, 0.5, 'x', 18), 0, Y0 - 1.7, -0.2), C.steel); // čepy lafety uvnitř
  k.paint(G, new THREE.SphereGeometry(0.585, 44, 28)); k.paint(G, at(cyl(0.5, 0.435, 0.3, 'z', 40), 0, 0, 0.5)); k.paint(G, at(cyl(0.435, 0.4, 0.06, 'z', 40), 0, 0, 0.68));
  // ústí je opravdu duté a je v něm vidět špička granátu
  const turn = (pts) => new THREE.LatheGeometry(pts.map(([q, z]) => new THREE.Vector2(q, z)), 44).rotateX(Math.PI / 2); k.barrel([[0.45, 0.375], [0.76, 0.365], [1.08, 0.345]], 40);
  k.paint(B, turn([[0.34, 1.079], [0.385, 1.1], [0.385, 1.1], [0.385, 1.32], [0.385, 1.32], [0.37, 1.345]])); k.metal(B, turn([[0.37, 1.345], [0.222, 1.345], [0.222, 1.345], [0.2, 1.325]]), '#3a382f'); k.metal(B, turn([[0.2, 1.325], [0.2, 1.085], [0.2, 1.085], [0.001, 1.085]]), '#0d0c0b');
  k.metal(B, new THREE.SphereGeometry(0.172, 28, 16).translate(0, 0, 1.06), '#5d5a41'); k.metal(B, at(cyl(0.04, 0.026, 0.05, 'z', 16), 0, 0, 1.245), '#8a7440');
  for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832; k.metal(B, at(cyl(0.024, 0.024, 0.012, 'z', 10), Math.sin(a) * 0.29, Math.cos(a) * 0.29, 1.348), '#050505'); } // otvory, kudy uniknou plyny
  k.fine(() => { for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832 + 0.26; k.bolt(G, Math.sin(a) * 0.475, Math.cos(a) * 0.475, 0.57, [Math.sin(a), Math.cos(a), 0.2], 0.022); } k.metal(B, at(ring(0.386, 0.007, 'z', 44), 0, 0, 1.11), '#2a2925'); k.metal(B, at(ring(0.372, 0.006, 'z', 44), 0, 0, 0.78), '#2a2925'); for (const s of [-1, 1]) k.paint(G, at(new THREE.TorusGeometry(0.06, 0.018, 8, 18, Math.PI), s * 0.24, 0.43, 0.48, 0, 90)); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832 + 0.5; k.metal(B, at(cyl(0.02, 0.02, 0.02, 'z', 6), Math.sin(a) * 0.34, Math.cos(a) * 0.34, 1.35), '#6f6b60'); } });
  return running();
} };

/** Otočný jeřábek na pravém zadním rohu střechy, rameno složené dozadu nad záď */
function crane(k) {
  const x = -0.92, z = -0.66, y = ROOF + 0.03;
  k.paint(H, at(cyl(0.13, 0.11, 0.09, 'y', 22), x, y + 0.04, z)); k.paint(H, at(cyl(0.062, 0.056, 0.42, 'y', 18), x, y + 0.28, z));
  k.paint(H, tube([[x, y + 0.42, z], [x, y + 0.56, z - 0.04], [x + 0.05, y + 0.62, z - 0.24], [x + 0.14, y + 0.62, z - 0.6], [x + 0.2, y + 0.6, z - 0.9]], 0.043, 26, 12)); k.paint(H, tube([[x, y + 0.16, z - 0.05], [x + 0.05, y + 0.38, z - 0.22], [x + 0.1, y + 0.59, z - 0.44]], 0.022, 12, 8));
  k.metal(H, at(cyl(0.065, 0.065, 0.14, 'x', 20), x + 0.13, y + 0.24, z), '#4a4840'); k.metal(H, at(cyl(0.012, 0.012, 0.17, 'x', 8), x + 0.27, y + 0.24, z)); k.metal(H, at(cyl(0.016, 0.016, 0.1, 'y', 8), x + 0.35, y + 0.28, z), C.wood); // naviják s klikou
  const hx = x + 0.2, hz = z - 0.92, hy = y + 0.58; k.metal(H, at(cyl(0.06, 0.06, 0.035, 'x', 20), hx, hy, hz), '#4a4840'); k.metal(H, at(cyl(0.007, 0.007, 0.34, 'y', 6), hx, hy - 0.2, hz - 0.05), '#3b382f'); k.metal(H, at(box(0.05, 0.08, 0.05, 0.01), hx, hy - 0.39, hz - 0.05), '#45413a'); k.metal(H, at(new THREE.TorusGeometry(0.05, 0.014, 8, 20, 4.4), hx, hy - 0.47, hz - 0.05, 0, 90, -130), '#45413a');
  k.metal(H, tube([[hx, hy + 0.06, hz], [x + 0.14, y + 0.69, z - 0.6], [x + 0.06, y + 0.68, z - 0.2], [x + 0.1, y + 0.3, z + 0.02]], 0.007, 24, 5), '#3b382f'); // lano
  k.fine(() => { k.boltRing(H, x, y + 0.085, z, 0.1, 6, 0.013); for (const q of [0.12, 0.4]) k.paint(H, at(cyl(0.072, 0.072, 0.03, 'y', 18), x, y + q, z)); });
}

function detail(k, r, back) {
  chassisDetail(k, TOP, false);
  const slope = (y, d = 0) => half(y) + d;
  // čelo: velké šrouby pásů, svary, očka pro zvedání, šrouby prstence
  for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) for (const v of [-0.09, 0.09]) { const c = Math.cos(58 / D), q = Math.sin(58 / D); k.bolt(H, s * 0.68 + (i / 5 - 0.5) * 0.96, 1.2 + v * c + 0.035 * q, 2.7 - v * q + 0.035 * c, [0, q, c], 0.026); }
    k.paint(H, at(new THREE.TorusGeometry(0.07, 0.022, 8, 20, Math.PI), ...on(s * 1.0, 2.62, 0.0))); }
  for (let i = 0; i < 20; i++) { const a = i / 20 * 6.2832, [x, y, z] = on(Math.sin(a) * 0.705, Y0 + Math.cos(a) * 0.705 * S45, 0.065); k.bolt(H, x, y, z, [0, 1, 1], 0.022); }
  for (const e of [-1, 1]) for (const v of [-0.09, 0.09]) k.bolt(H, ...on(0.95 + e * 0.12, 2.34 + v * S45, 0.055).slice(0, 3), [0, 1, 1], 0.012); k.paint(H, at(box(0.34, 0.03, 0.12, 0.008), ...on(0.95, 2.44, 0.05)));
  k.both((s) => {
    // zuby, kterými do sebe zapadá čelo s boky a boky se zádí; svar mezi vanou a nástavbou
    const X = (y) => s * slope(y, 0.003), zf = (y) => FACE - y - 0.2, zb = (y) => (y < TOP ? -1.2 : back(y));
    for (const [y, b, o] of [[1.24, 1.5, 0], [1.5, TOP, 1], [TOP, 2.1, 0], [2.1, 2.44, 1], [2.44, 2.74, 0]]) { const w = o ? 0.13 : 0.02; groove(k, H, [X(y), y, zf(y) - w], [X(b), b, zf(b) - w], 0.011); groove(k, H, [X(y), y, zf(y) - 0.02], [X(y), y, zf(y) - 0.13], 0.011); if (y >= TOP) { groove(k, H, [X(y), y, zb(y) + w + 0.05], [X(b), b, zb(b) + w + 0.05], 0.011); groove(k, H, [X(y), y, zb(y) + 0.07], [X(y), y, zb(y) + 0.18], 0.011); } }
    groove(k, H, [X(TOP), TOP, 1.72], [X(TOP), TOP, -1.16], 0.012);
    // zvedací háky, madla, střílna, šrouby stropu
    for (const z of [0.55, -0.6]) { const y = 2.6, n = 19; k.paint(H, at(cyl(0.05, 0.045, 0.09, 'x', 16), s * slope(y, 0.03), y, z, 0, 0, s * n)); k.paint(H, at(cyl(0.07, 0.07, 0.022, 'x', 16), s * slope(y, 0.085), y + 0.025, z, 0, 0, s * n)); }
    for (const z of [0.1, -0.15]) k.metal(H, tube([[s * slope(2.0, 0.0), 2.0, z], [s * slope(2.0, 0.07), 2.02, z], [s * slope(2.0, 0.07), 2.02, z - 0.16], [s * slope(2.0, 0.0), 2.0, z - 0.16]], 0.011, 14, 6));
    k.paint(H, at(cyl(0.11, 0.09, 0.05, 'x', 22), s * slope(2.28, 0.01), 2.28, s > 0 ? 0.1 : -0.3, 0, 0, s * 19)); k.metal(H, at(cyl(0.024, 0.024, 0.012, 'x', 12), s * slope(2.28, 0.04), 2.29, s > 0 ? 0.1 : -0.3, 0, 0, s * 19), '#070707');
    for (let i = 0; i < 9; i++) k.bolt(H, s * (r - 0.06), ROOF + 0.028, 0.78 - i * 0.2, [0, 1, 0], 0.015); for (let i = 0; i < 5; i++) for (const z of [0.84, -0.88]) k.bolt(H, s * (0.12 + i * 0.25), ROOF + 0.028, z, [0, 1, 0], 0.015);
    for (const o of [-0.13, 0.13]) k.bolt(H, 0.1 + s * 0.3, 2.26 + o, back(2.26 + o) - 0.05, [0, 0.25, -1], 0.017);
  });
  // vlečné lano na pravém boku a náhradní články v držáku vlevo
  { const P = (y, z) => [-slope(y, 0.03), y, z]; rope(k, H, [P(1.92, 1.35), P(1.9, 0.7), P(1.88, 0), P(1.9, -0.8)], 0.022); for (const z of [1.1, 0.3, -0.5]) k.metal(H, at(box(0.02, 0.1, 0.035, 0.004), -slope(1.9, 0.055), 1.9, z, 0, 0, -19), '#33322c'); }
  // lopata a krumpáč na levém boku vany
  k.metal(H, at(cyl(0.018, 0.018, 1.0, 'z', 9), 1.69, 1.42, 0.86), C.wood); k.metal(H, at(box(0.014, 0.21, 0.28, 0.005), 1.68, 1.42, 1.48), '#504e46'); k.metal(H, at(cyl(0.016, 0.02, 0.86, 'z', 9), 1.69, 1.54, -0.28), C.wood); k.metal(H, at(box(0.03, 0.5, 0.045, 0.01), 1.69, 1.5, 0.13), '#4a4942');
  for (const [y, z] of [[1.42, 1.22], [1.42, 0.5], [1.54, -0.02], [1.54, -0.6]]) { k.metal(H, at(box(0.05, 0.075, 0.03, 0.006), 1.685, y, z), '#33322c'); k.bolt(H, 1.71, y, z, [1, 0, 0], 0.012); }
  for (const z of [-0.78, -0.32]) k.paint(H, at(box(0.03, 0.82, 0.03, 0.006), slope(2.2, 0.03), 2.2, z, 0, 0, 19));
  // poklop: závěsy po stranách, madla, zámek; průlez: madlo, střílna
  for (const s of [-1, 1]) { for (const o of [-0.34, 0.34]) { k.metal(H, at(cyl(0.02, 0.02, 0.13, 'x', 10), 0.1 + o, ROOF + 0.07, -0.46 + s * 0.37)); k.paint(H, at(box(0.07, 0.014, 0.16, 0.004), 0.1 + o, ROOF + 0.077, -0.46 + s * 0.28)); } k.metal(H, tube([[0.02, ROOF + 0.07, -0.46 + s * 0.12], [0.02, ROOF + 0.12, -0.46 + s * 0.12], [0.18, ROOF + 0.12, -0.46 + s * 0.12], [0.18, ROOF + 0.07, -0.46 + s * 0.12]], 0.011, 14, 6)); }
  k.boltRing(H, 0, ROOF + 0.055, 0.42, 0.16, 8, 0.011); k.boltRing(H, 0.95, ROOF + 0.055, -0.62, 0.16, 8, 0.011); k.boltRing(H, -0.82, ROOF + 0.04, 0.2, 0.25, 10, 0.012);
  k.metal(H, at(cyl(0.05, 0.045, 0.03, 'z', 16), 0.1, 2.26, back(2.26) - 0.095, 14.6), '#161513'); k.metal(H, tube([[0.3, 2.18, back(2.18) - 0.08], [0.3, 2.18, back(2.18) - 0.13], [0.3, 2.34, back(2.34) - 0.13], [0.3, 2.34, back(2.34) - 0.08]], 0.01, 12, 6));
  for (const y of [1.98, 2.2, 2.42]) k.metal(H, tube([[-0.62, y, back(y)], [-0.62, y, back(y) - 0.08], [-0.9, y, back(y) - 0.08], [-0.9, y, back(y)]], 0.013, 14, 6)); // stupačky na střechu
}
