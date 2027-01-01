// Pz 41 Eber: hranatý těžký tank s kolmými pláty. Každý díl stojí samostatně, aby zblízka odpovídal skutečné konstrukci těžkých tanků z roku 1942.
import * as THREE from 'three';
import { box, cyl, ring, tube, prism, loft, at, scalePts, C } from '../kit.js';
import { gear, fenders, mgBall } from './shared.js';
const H = 'hull', T = 'turret', G = 'gun', B = 'barrel', GROOVE = '#1d1c19', STRAP = '#33322c', D = 57.2958;
const arc = (R, a0, a1, n, x0 = 0, z0 = 0) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (i / n) * (a1 - a0); return [x0 + Math.sin(a) * R, z0 + Math.cos(a) * R]; });

export const eber = { own: true, paint: { seed: 341, style: 'blob', colors: ['#968659', '#6a6e4c', '#968659'], mud: '#6b5840' }, build(k) {
  // ===== korba =====
  const TOP = 1.78, F = 1.9; // výška stropu a čelní deska řidiče
  const nose = [[F + 0.06, 1.24], [F, TOP]]; chassis(k, TOP, nose, [[F + 0.05, 1.17], [F, TOP - 0.005]]);
  k.both((s) => { k.hatch(H, s * 0.82, TOP - 0.01, 1.42, 0.25, { ry: s * 90 }); k.headlight(H, s * 1.32, TOP + 0.12, 1.72, 0.1, false); });
  mgBall(k, -0.72, 1.5, F + 0.1, 0.19);
  k.paint(H, at(box(0.78, 0.34, 0.1, 0.025), 0.72, 1.5, F + 0.07)); k.metal(H, at(box(0.5, 0.045, 0.02), 0.72, 1.51, F + 0.13), '#090909'); // průzor řidiče
  k.metal(H, at(cyl(0.022, 0.022, 2.4, 'z', 8), -1.56, TOP + 0.035, 0.1), '#6b5136');
  k.fine(() => hullDetail(k, TOP, F));

  // ===== věž: jeden ohnutý plát, vpředu rovný =====
  const horse = [...arc(1.12, Math.PI / 2, Math.PI * 1.5, 26, 0, -0.18), [-1.1, 0.62], [-0.86, 1.08], [0.86, 1.08], [1.1, 0.62]];
  k.paint(T, cyl(1.12, 1.12, 0.05, 'y', 40)); k.paint(T, loft([{ y: 0.03, pts: horse }, { y: 0.83, pts: horse }, { y: 0.86, pts: scalePts(horse, 0.975) }], 0.4));
  k.paint(T, at(cyl(0.37, 0.37, 0.27, 'y', 36), 0.5, 0.98, -0.42)); k.hatch(T, 0.5, 1.1, -0.42, 0.27, { ry: 90 });
  k.paint(T, at(box(0.56, 0.05, 0.4, 0.012), -0.52, 0.88, -0.2)); k.antenna(T, -0.72, 0.85, -0.85, 2.0);
  const bin = [...arc(1.42, Math.PI * 0.815, Math.PI * 1.185, 12, 0, -0.18), ...arc(1.14, Math.PI * 1.185, Math.PI * 0.815, 12, 0, -0.18)]; k.paint(T, loft([{ y: 0.24, pts: bin }, { y: 0.66, pts: bin }], 0.4)); // zaoblená schránka na zádi
  k.both((s) => { k.spareLinks(T, s * 1.15, 0.43, 0.3, 4, 0.42, { ry: s * 88 }); k.smoke(T, s * 1.12, 0.7, 0.72, s * 45, 3); });
  k.decal(T, 1.09, 0.46, -0.42, 103, 0, 0.4); k.decal(T, -1.09, 0.46, -0.42, -103, 0, 0.4); k.fine(() => turretDetail(k));

  // ===== maska a dělo =====
  k.paint(G, at(box(1.52, 0.66, 0.2, 0.05), 0, 0, 0.06)); k.paint(G, at(box(0.78, 0.54, 0.1, 0.05), 0, 0, 0.19)); k.paint(G, at(cyl(0.255, 0.19, 0.42, 'z', 30), 0, 0, 0.4));
  k.barrel([[0.58, 0.165], [0.66, 0.15], [0.7, 0.128], [1.45, 0.121], [1.5, 0.104], [3.42, 0.083], [3.44, 0.094], [3.52, 0.094], [3.53, 0.083]], 28);
  // dvoukomorová úsťová brzda s bočními okny
  k.metal(B, at(cyl(0.066, 0.066, 0.44, 'z', 20), 0, 0, 3.75), C.dark); k.barrel([[3.53, 0.1], [3.56, 0.142], [3.62, 0.15], [3.65, 0.15]], 28); k.barrel([[3.755, 0.15], [3.85, 0.15]], 28); k.barrel([[3.945, 0.145], [3.985, 0.125]], 28);
  for (const [a, b] of [[3.64, 3.77], [3.84, 3.955]]) for (const s of [-1, 1]) k.paint(B, at(box(0.13, 0.03, b - a, 0.006), 0, s * 0.125, (a + b) / 2)); k.bore(3.985, 0.052);
  k.fine(() => gunDetail(k));
  return running();
} };

export const running = () => gear({ x: 1.42, w: 0.72, p: 0.145, road: [0.42, [1.85, 0.93, 0.01, -0.91, -1.83], 'steel'], inner: [1.39, 0.47, -0.45, -1.37], drive: [0.38, 0.74, 2.5], idler: [0.32, 0.62, -2.6] });
/** Spodek korby, blatníky a motorová paluba. nose/side = obrys čela vany a horní korby; stejný podvozek má i Grobian */
export function chassis(k, TOP, nose, side, filters = true) {
  k.paint(H, prism([[2.55, 0.44], [3.05, 0.86], [2.95, 1.14], ...nose, [-2.95, TOP], [-3.1, 1.66], [-3.12, 0.7], [-2.85, 0.44]], 2.1, 0.015));
  k.paint(H, at(prism([...side, [-2.95, TOP - 0.005], [-3.05, 1.6], [-3.05, 1.17]], 3.3, 0.018), 0, 0, 0)); fenders(k, 1.42, 1.15, 0.7, -3.05, 2.75, 0.5);
  k.both((s) => {
    for (let i = 0; i < 4; i++) k.paint(H, at(box(0.018, 0.27, 1.38, 0.004), s * 1.775, 1.03, 1.95 - i * 1.4)); // boční zástěrky po čtyřech dílech
    k.paint(H, at(prism([[2.5, 0.62], [3.24, 0.72], [3.27, 0.92], [3.05, 1.12], [2.5, 1.14]], 0.1, 0.012), s * 1.0, 0, 0)); // bočnice vany protažené dopředu s okem pro vlečení
    // vzduchové filtry v rozích zádi (pozdější stroje je nemají), hadice na motorovou palubu a tlumiče v litých krytech
    if (filters) { k.metal(H, at(cyl(0.2, 0.2, 0.62, 'y', 26), s * 1.22, 1.32, -3.32), '#6d6a52'); k.metal(H, tube([[s * 1.22, 1.6, -3.32], [s * 1.22, 1.84, -3.3], [s * 1.16, 1.97, -3.1], [s * 1.02, 1.95, -2.82], [s * 0.86, 1.82, -2.68]], 0.062, 26, 12), C.canvas); }
    k.metal(H, at(cyl(0.115, 0.115, 0.72, 'y', 20), s * 0.52, 1.4, -3.3), C.rust); k.paint(H, at(box(0.34, 0.3, 0.3, 0.05), s * 0.52, 1.03, -3.26));
    k.grille(H, s * 1.02, TOP + 0.02, -1.62, 0.96, 0.62, 7); k.grille(H, s * 1.02, TOP + 0.02, -2.46, 0.96, 0.5, 6);
  });
  k.paint(H, at(box(0.86, 0.05, 0.8, 0.012), 0, TOP + 0.01, -2.05));
}
export function groove(k, node, a, b, w = 0.007) { const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), L = d.length(), g = new THREE.BoxGeometry(w, L, w * 0.7); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); k.metal(node, g, GROOVE); }
export const clip = (k, node, x, y, z, w = 0.09, ry = 0) => { k.metal(node, at(box(w, 0.012, 0.03), x, y + 0.045, z, 0, ry), STRAP); for (const e of [-1, 1]) k.metal(node, at(box(0.012, 0.05, 0.03), x + Math.cos(ry / D) * e * w / 2, y + 0.022, z - Math.sin(ry / D) * e * w / 2, 0, ry), STRAP); };
/** Vlečné lano: spletené pramínky, objímka a oko */
export function rope(k, node, pts, r = 0.02) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.3), L = c.getLength(), n = Math.round(L / 0.045); k.metal(node, new THREE.TubeGeometry(c, Math.round(L / 0.09), r, 7), '#5b5449');
  for (let s = 0; s < 3; s++) { const q = []; for (let i = 0; i <= n; i++) { const p = c.getPointAt(i / n), t = c.getTangentAt(i / n), a = i * 0.75 + s * 2.094, u = new THREE.Vector3(0, 1, 0).addScaledVector(t, -t.y).normalize(), v = new THREE.Vector3().crossVectors(t, u); q.push(p.addScaledVector(u, Math.cos(a) * r * 0.62).addScaledVector(v, Math.sin(a) * r * 0.62)); } k.metal(node, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q), n, r * 0.52, 4), '#6a6255'); }
  for (const e of [0, 1]) { const p = c.getPointAt(e), t = c.getTangentAt(e).multiplyScalar(e ? 1 : -1), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), t), m = new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)); k.metal(node, cyl(r * 1.5, r * 1.35, 0.13, 'z', 12).translate(0, 0, 0.02).applyMatrix4(m), '#45413a'); k.metal(node, ring(0.045, 0.017, 'y', 18).scale(0.85, 1, 1.25).translate(0, 0, 0.13).applyMatrix4(m), '#45413a'); }
}

function hullDetail(k, TOP, F) {
  chassisDetail(k, TOP);
  // zazubené spoje plátů: čelo, bok a záď do sebe zapadají
  k.both((s) => { const x = s * 1.6515; for (const [z, d] of [[F - 0.02, -1], [-2.9, 1]]) { const w = 0.1 * d; [[1.18, 1.38, 0], [1.38, 1.58, 1], [1.58, TOP, 0]].forEach(([a, b, o], i) => { groove(k, H, [x, a, z + w * (o ? 1 : 0.25)], [x, b, z + w * (o ? 1 : 0.25)], 0.009); if (i) groove(k, H, [x, a, z + w * 0.25], [x, a, z + w], 0.009); }); }
    // světlomet: konzola, kabel do trubky
    k.paint(H, at(box(0.08, 0.05, 0.1), s * 1.32, TOP + 0.02, 1.68)); k.metal(H, tube([[s * 1.32, TOP + 0.05, 1.62], [s * 1.36, TOP + 0.02, 1.5], [s * 1.36, TOP + 0.012, 1.3]], 0.011, 14, 6), C.dark); k.metal(H, at(cyl(0.014, 0.014, 0.12, 'z', 8), s * 1.36, TOP + 0.012, 1.28));
    // periskop v poklopu a jeho kryt
    k.paint(H, at(box(0.15, 0.09, 0.12, 0.012), s * 0.82 + s * 0.08, TOP + 0.13, 1.56, -8, s * -18)); k.add(H, 'glass', at(box(0.11, 0.045, 0.01), s * 0.9 - s * 0.02, TOP + 0.135, 1.623, -8, s * -18), '#20333a');
    // víčka nádrže, vody a zvedací jeřábek
    k.paint(H, at(cyl(0.085, 0.08, 0.035, 'y', 22), s * 0.6, TOP + 0.015, -1.22)); k.paint(H, at(box(0.13, 0.02, 0.022), s * 0.6, TOP + 0.043, -1.22)); k.boltRing(H, s * 0.6, TOP + 0.03, -1.22, 0.068, 6, 0.009);
    for (const z of [-1.1, 1.1]) { k.paint(H, at(cyl(0.05, 0.045, 0.05, 'y', 16), s * 1.48, TOP + 0.02, z)); k.metal(H, at(cyl(0.026, 0.026, 0.012, 'y', 12), s * 1.48, TOP + 0.044, z), '#111110'); }
    // obruba a uzavírací páka poklopů posádky, šrouby stropu
    for (let i = 0; i < 12; i++) k.bolt(H, s * (0.25 + i * 0.115), TOP, 1.82, [0, 1, 0], 0.0125); for (let i = 0; i < 5; i++) k.bolt(H, s * 1.6, TOP, 1.6 - i * 0.55, [0, 1, 0], 0.0125);
  });
  // lana na obou stranách stropu
  rope(k, H, [[1.42, TOP + 0.03, 1.95 - 0.55], [1.44, TOP + 0.03, 0.9], [1.43, TOP + 0.03, 0], [1.4, TOP + 0.03, -0.75]]); rope(k, H, [[-1.4, TOP + 0.03, 1.3], [-1.44, TOP + 0.03, 0.6], [-1.42, TOP + 0.03, -0.2], [-1.38, TOP + 0.03, -0.8]]); for (const z of [0.95, 0.1, -0.6]) { clip(k, H, 1.435, TOP, z, 0.1); clip(k, H, -1.43, TOP, z, 0.1); }
  for (const z of [1.1, 0.3, -0.5]) clip(k, H, -1.56, TOP, z, 0.13); for (let i = 1; i < 3; i++) k.metal(H, at(cyl(0.017, 0.017, 2.3, 'z', 8), -1.56 + i * 0.034, TOP + 0.03, 0.1 - i * 0.03), i % 2 ? '#77593a' : '#6b5136');
  // nářadí na čelní desce a na nose: lopata, kladivo, páčidlo
  { const y = 1.16, slope = 5.6; k.metal(H, at(cyl(0.017, 0.017, 0.9, 'x', 8), -0.05, y + 0.115, 2.16), C.wood); k.metal(H, at(box(0.28, 0.014, 0.2, 0.004), 0.52, y + 0.1, 2.16, slope), '#504e46'); k.metal(H, at(cyl(0.015, 0.018, 0.76, 'x', 8), 0.0, y + 0.085, 2.42), C.wood); k.metal(H, at(box(0.07, 0.07, 0.17, 0.01), -0.38, y + 0.08, 2.42, slope), '#4a4942'); for (const x of [-0.3, 0.2]) { clip(k, H, x, y + 0.07, 2.16, 0.03, 90); clip(k, H, x + 0.05, y + 0.045, 2.42, 0.03, 90); } }
  // průzor řidiče: horní a dolní posuvný štít ve vodítkách, dva otvory pro periskop, rám kulometu
  { const x = 0.72, z = F + 0.12; k.paint(H, at(box(0.56, 0.1, 0.035, 0.008), x, 1.585, z + 0.012)); k.paint(H, at(box(0.56, 0.1, 0.035, 0.008), x, 1.438, z + 0.012)); for (const e of [-1, 1]) { k.paint(H, at(box(0.05, 0.3, 0.045, 0.008), x + e * 0.31, 1.51, z + 0.008)); for (const y of [1.41, 1.51, 1.61]) k.bolt(H, x + e * 0.31, y, z + 0.03, [0, 0, 1], 0.013); k.metal(H, at(cyl(0.017, 0.017, 0.02, 'z', 12), x + e * 0.055, 1.715, F + 0.035), '#070707'); k.paint(H, at(ring(0.022, 0.006, 'z', 14), x + e * 0.055, 1.715, F + 0.045)); } k.add(H, 'glass', at(box(0.42, 0.026, 0.008), x, 1.51, z + 0.022), '#1b3034'); k.paint(H, at(box(0.84, 0.022, 0.06), x, 1.69, F + 0.05)); }
  // strop: větrák, výztuha před věží, antény, světlo do kolony
  k.paint(H, at(cyl(0.14, 0.14, 0.02, 'y', 26), 0, TOP + 0.005, 1.52)); k.paint(H, at(new THREE.SphereGeometry(0.12, 22, 8, 0, 6.2832, 0, 1.3).scale(1, 0.5, 1), 0, TOP + 0.02, 1.52)); k.boltRing(H, 0, TOP + 0.012, 1.52, 0.13, 8, 0.01); k.paint(H, at(box(1.5, 0.035, 0.045, 0.01), 0, TOP + 0.012, 1.18));
  k.paint(H, at(new THREE.SphereGeometry(0.07, 18, 9, 0, 6.2832, 0, 1.5708).scale(1, 0.7, 1.5), 1.55, 1.24, 2.35)); k.add(H, 'glass', at(box(0.09, 0.014, 0.01), 1.55, 1.255, 2.45), '#e0d6b4'); k.metal(H, at(cyl(0.013, 0.013, 0.09, 'y', 8), 1.55, 1.2, 2.34));
}
export function chassisDetail(k, TOP, filters = true) {
  k.both((s) => {
    for (let i = 0; i < 4; i++) { const z0 = 1.95 - i * 1.4; for (let j = 0; j < 6; j++) k.bolt(H, s * 1.785, 1.13, z0 + (j / 5 - 0.5) * 1.22, [s, 0, 0], 0.014); k.paint(H, at(box(0.008, 0.02, 1.3), s * 1.787, 0.93, z0)); }
    // oko pro vlečení s třmenem
    k.metal(H, at(cyl(0.062, 0.062, 0.104, 'x', 20), s * 1.0, 0.83, 3.13), '#0c0c0b'); k.metal(H, at(cyl(0.032, 0.032, 0.26, 'x', 12), s * 1.0, 0.83, 3.13), '#77736a'); k.metal(H, at(cyl(0.05, 0.05, 0.03, 'x', 6), s * 1.14, 0.83, 3.13), '#5a574e'); k.metal(H, at(new THREE.TorusGeometry(0.1, 0.03, 9, 22, Math.PI), s * 1.0, 0.82, 3.16, 90, 0, 180), '#5d594f');
    // sklopné přední blatníky
    for (const o of [-0.26, 0, 0.26]) k.metal(H, at(cyl(0.016, 0.016, 0.16, 'x', 9), s * 1.42 + o, 1.168, 2.765)); k.paint(H, at(box(0.02, 0.12, 0.44, 0.004), s * 1.775, 1.02, 2.93, 26)); k.metal(H, tube([[s * 1.12, 1.17, 2.5], [s * 1.12, 1.24, 2.62], [s * 1.12, 1.2, 2.84]], 0.009, 10, 6));
    // vzduchový filtr: spony, víko, žebra; příruba hadice; objímky
    if (filters) { for (const y of [1.06, 1.18, 1.46, 1.6]) k.metal(H, at(ring(0.202, 0.008, 'y', 28), s * 1.22, y, -3.32), '#4c4a3a'); k.metal(H, at(cyl(0.212, 0.206, 0.03, 'y', 28), s * 1.22, 1.625, -3.32), '#5c5945'); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.6; k.metal(H, at(box(0.03, 0.09, 0.016), s * 1.22 + Math.sin(a) * 0.212, 1.57, -3.32 + Math.cos(a) * 0.212, 0, a * D), '#8a8578'); } }
    if (filters) { k.paint(H, at(box(0.36, 0.05, 0.06), s * 1.22, 1.3, -3.13)); k.paint(H, at(box(0.36, 0.05, 0.06), s * 1.22, 1.5, -3.13)); k.metal(H, at(ring(0.066, 0.011, 'y', 18), s * 1.22, 1.68, -3.32), '#2c2b27'); k.paint(H, at(cyl(0.11, 0.1, 0.05, 'y', 22), s * 0.86, TOP + 0.025, -2.68)); k.boltRing(H, s * 0.86, TOP + 0.05, -2.68, 0.088, 6, 0.011); }
    if (filters) { for (let i = 1; i < 14; i++) { const t = i / 14, q = new THREE.CatmullRomCurve3([[1.22, 1.6, -3.32], [1.22, 1.84, -3.3], [1.16, 1.97, -3.1], [1.02, 1.95, -2.82], [0.86, 1.82, -2.68]].map(([a, b, c]) => new THREE.Vector3(a * s, b, c)), false, 'catmullrom', 0.2), p = q.getPointAt(t), g = ring(0.063, 0.006, 'z', 14); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), q.getTangentAt(t))); k.metal(H, g.translate(p.x, p.y, p.z), '#57523a'); } }
    // tlumič: plechový kryt s průduchy, víko a šrouby litého krytu
    for (let i = 0; i < 9; i++) { const a = Math.PI + (i / 8 - 0.5) * 2.5; k.metal(H, at(box(0.052, 0.6, 0.007), s * 0.52 + Math.sin(a) * 0.17, 1.47, -3.3 + Math.cos(a) * 0.17, 0, a * D), i % 2 ? '#5f4636' : '#69503e'); } for (const y of [1.25, 1.47, 1.7]) k.metal(H, at(new THREE.TorusGeometry(0.174, 0.008, 6, 22, 2.6).rotateX(Math.PI / 2).rotateY(Math.PI - 0.27 + 0.0), s * 0.52, y, -3.3), '#463629'); k.metal(H, at(cyl(0.075, 0.07, 0.1, 'y', 18), s * 0.52, 1.79, -3.3), '#4b3527'); k.metal(H, at(cyl(0.062, 0.062, 0.012, 'y', 16), s * 0.52, 1.842, -3.3), '#0d0b0a'); k.paint(H, at(box(0.17, 0.012, 0.15), s * 0.52, 1.89, -3.36, -28)); k.metal(H, at(cyl(0.008, 0.008, 0.16, 'x', 6), s * 0.52, 1.872, -3.27));
    for (const a of [-0.13, 0.13]) for (const b of [0.93, 1.13]) k.bolt(H, s * 0.52 + a, b, -3.412, [0, 0, -1], 0.017);
    // mřížky chladičů: okraj víka s čepy, ventilátor pod mřížkou
    for (const z of [-1.62, -2.46]) { k.metal(H, at(cyl(0.18, 0.18, 0.012, 'y', 24), s * 1.02, TOP + 0.012, z), '#0f0f0e'); for (let i = 0; i < 8; i++) k.metal(H, at(box(0.16, 0.008, 0.05), s * 1.02 + Math.sin(i * 0.785) * 0.1, TOP + 0.022, z + Math.cos(i * 0.785) * 0.1, 20, i * 45 + 90), '#4a4840'); for (const o of [-0.3, 0.3]) k.metal(H, at(cyl(0.014, 0.014, 0.12, 'x', 8), s * 1.02 + o, TOP + 0.045, z + 0.33)); }
    groove(k, H, [s * 0.5, TOP + 0.001, -1.25], [s * 0.5, TOP + 0.001, -2.9]); groove(k, H, [s * 1.54, TOP + 0.001, -1.25], [s * 1.54, TOP + 0.001, -2.9]);
  });
  k.spareLinks(H, 0, 0.985, 3.05, 1, 0.7, { rx: -20 }); for (const x of [-0.48, 0.48]) k.spareLinks(H, x, 0.985, 3.05, 1, 0.2, { rx: -20 }); k.metal(H, at(box(1.3, 0.03, 0.03), 0, 1.08, 3.0, -20), STRAP);
  for (let i = 0; i < 14; i++) k.bolt(H, (i / 13 - 0.5) * 1.75, 1.17, 2.86, [0, 1, 0.1], 0.016); for (let i = 0; i < 12; i++) k.bolt(H, (i / 11 - 0.5) * 1.75, 0.78, 2.98, [0, 0.2, 1], 0.017);
  // motorová paluba: víko s větracími hříbky, panty, madla, spáry
  for (const x of [-0.2, 0.2]) { k.paint(H, at(cyl(0.12, 0.12, 0.03, 'y', 24), x, TOP + 0.045, -2.05)); k.metal(H, at(cyl(0.09, 0.09, 0.03, 'y', 20), x, TOP + 0.07, -2.05), '#171715'); k.paint(H, at(new THREE.SphereGeometry(0.135, 24, 8, 0, 6.2832, 0, 1.2).scale(1, 0.42, 1), x, TOP + 0.065, -2.05)); }
  for (const x of [-0.28, 0.28]) { k.metal(H, at(cyl(0.016, 0.016, 0.16, 'x', 9), x, TOP + 0.035, -1.63)); k.paint(H, at(box(0.12, 0.012, 0.12), x, TOP + 0.043, -1.7)); k.metal(H, tube([[x - 0.06, TOP + 0.036, -2.38], [x - 0.06, TOP + 0.075, -2.38], [x + 0.06, TOP + 0.075, -2.38], [x + 0.06, TOP + 0.036, -2.38]], 0.009, 14, 6)); } for (let i = 0; i < 7; i++) for (const e of [-1, 1]) k.bolt(H, e * 0.4, TOP + 0.035, -1.7 - i * 0.117, [0, 1, 0], 0.012);
  groove(k, H, [-1.6, TOP + 0.001, -1.24], [1.6, TOP + 0.001, -1.24]); groove(k, H, [-1.6, TOP + 0.001, -2.92], [1.6, TOP + 0.001, -2.92]); for (let i = 0; i < 16; i++) { k.bolt(H, (i / 15 - 0.5) * 3.0, TOP, -1.19, [0, 1, 0], 0.012); }
  // záď: kryt startéru, zvedák, tažný hák, hranol, skříňka na nářadí, zadní světlo
  { const z = -3.125; k.paint(H, at(cyl(0.13, 0.13, 0.04, 'z', 26), 0, 1.38, z - 0.015)); for (let i = 0; i < 8; i++) k.bolt(H, Math.sin(i * 0.785) * 0.105, 1.38 + Math.cos(i * 0.785) * 0.105, z - 0.035, [0, 0, -1], 0.012); k.metal(H, at(cyl(0.03, 0.03, 0.03, 'z', 12), 0, 1.38, z - 0.04), '#141413');
    k.metal(H, at(box(0.2, 0.17, 0.15, 0.02), -0.42, 0.76, z - 0.1), '#3f3e38'); k.metal(H, at(cyl(0.05, 0.045, 0.62, 'x', 16), -0.02, 0.76, z - 0.1), '#4b4a43'); k.metal(H, at(cyl(0.03, 0.03, 0.2, 'x', 12), 0.36, 0.76, z - 0.1), '#8a8578'); k.metal(H, at(box(0.05, 0.13, 0.12, 0.01), 0.46, 0.76, z - 0.1), '#3f3e38'); for (const x of [-0.2, 0.2]) { k.paint(H, at(box(0.05, 0.15, 0.06, 0.006), x, 0.76, z - 0.03)); k.metal(H, at(ring(0.056, 0.008, 'x', 18), x, 0.76, z - 0.1), STRAP); }
    k.paint(H, at(box(0.3, 0.2, 0.035, 0.02), 0, 1.03, z - 0.01)); k.metal(H, at(cyl(0.045, 0.04, 0.12, 'z', 14), 0, 1.03, z - 0.08)); k.metal(H, at(ring(0.06, 0.022, 'x', 18), 0, 1.03, z - 0.18)); k.metal(H, at(cyl(0.014, 0.014, 0.15, 'x', 8), 0, 1.1, z - 0.1), '#8a8578'); for (const a of [-0.11, 0.11]) for (const b of [-0.06, 0.06]) k.bolt(H, a, 1.03 + b, z - 0.03, [0, 0, -1], 0.018);
    k.paint(H, at(box(0.34, 0.2, 0.16, 0.015), 0.86, 0.86, z - 0.08)); k.paint(H, at(box(0.36, 0.02, 0.18), 0.86, 0.965, z - 0.08)); for (const e of [-0.1, 0.1]) k.metal(H, at(box(0.03, 0.07, 0.012), 0.86 + e, 0.94, z - 0.166)); k.metal(H, at(box(0.3, 0.2, 0.1, 0.01), -0.86, 0.86, z - 0.055), '#6d5237'); for (const e of [-0.08, 0.08]) k.metal(H, at(box(0.03, 0.215, 0.11), -0.86 + e, 0.86, z - 0.056), STRAP);
    k.paint(H, at(box(0.1, 0.07, 0.05, 0.012), 1.5, 1.23, -3.08)); k.add(H, 'glass', at(cyl(0.02, 0.02, 0.008, 'z', 12), 1.48, 1.23, -3.108), '#7d1712'); k.add(H, 'glass', at(cyl(0.013, 0.013, 0.008, 'z', 10), 1.525, 1.23, -3.108), '#c9b98a');
    for (let i = 0; i < 9; i++) k.bolt(H, (i / 8 - 0.5) * 1.8, 0.6, z + 0.02, [0, 0, -1], 0.018); k.both((s) => { k.metal(H, at(cyl(0.03, 0.03, 0.22, 'x', 12), s * 0.98, 0.72, z - 0.06), '#77736a'); for (const e of [-0.07, 0.07]) k.paint(H, at(box(0.035, 0.17, 0.13, 0.015), s * 0.98 + e, 0.73, z - 0.04)); }); }
}

function turretDetail(k) {
  const side = (a, y, r = 1.12) => [Math.sin(a) * r, y, -0.18 + Math.cos(a) * r];
  // velitelská věžička: pět štěrbin v rámečcích, šrouby příruby, kruhová lišta
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832 + 0.3, s = Math.sin(a), c = Math.cos(a), P = (d, o = 0) => [0.5 + s * (0.37 + d) + c * o, -0.42 + c * (0.37 + d) - s * o]; let [x, z] = P(0.008); k.paint(T, at(box(0.24, 0.085, 0.03, 0.008), x, 1.0, z, 0, a * D)); [x, z] = P(0.024); k.metal(T, at(box(0.17, 0.022, 0.006), x, 1.0, z, 0, a * D), '#050505'); for (const o of [-0.1, 0.1]) { const [u, v] = P(0.022, o); k.bolt(T, u, 1.0, v, [s, 0, c], 0.01); } }
  k.paint(T, at(cyl(0.42, 0.4, 0.03, 'y', 36), 0.5, 0.875, -0.42)); k.boltRing(T, 0.5, 0.888, -0.42, 0.4, 14, 0.013); k.paint(T, at(ring(0.372, 0.012, 'y', 36), 0.5, 1.095, -0.42)); k.metal(T, tube([[0.5 - 0.33, 1.1, -0.42 - 0.12], [0.5 - 0.4, 1.2, -0.42 - 0.16], [0.5 - 0.44, 1.1, -0.42 - 0.17], [0.5 - 0.43, 0.9, -0.42 - 0.17]], 0.012, 16, 7)); // rameno s pružinou
  for (let i = 0; i < 7; i++) k.metal(T, at(ring(0.026, 0.005, 'y', 10), 0.5 - 0.437, 0.92 + i * 0.016, -0.592), '#77736a');
  // hranatý poklop nabíječe, periskop, ventilátor, signální otvor
  for (const x of [-0.7, -0.34]) { k.metal(T, at(cyl(0.017, 0.017, 0.11, 'x', 9), x, 0.905, 0.012)); k.paint(T, at(box(0.07, 0.012, 0.12), x, 0.915, -0.05)); } k.metal(T, tube([[-0.6, 0.905, -0.3], [-0.6, 0.945, -0.3], [-0.44, 0.945, -0.3], [-0.44, 0.905, -0.3]], 0.01, 14, 6)); k.metal(T, at(box(0.58, 0.006, 0.42), -0.52, 0.862, -0.2), GROOVE); for (const a of [-0.76, -0.28]) for (const b of [-0.36, -0.04]) k.bolt(T, a, 0.905, b, [0, 1, 0], 0.012);
  k.periscope(T, -0.45, 0.86, 0.32); k.paint(T, at(cyl(0.17, 0.17, 0.02, 'y', 28), 0, 0.865, -0.72)); k.paint(T, at(new THREE.SphereGeometry(0.145, 26, 9, 0, 6.2832, 0, 1.25).scale(1, 0.5, 1), 0, 0.875, -0.72)); k.boltRing(T, 0, 0.873, -0.72, 0.155, 10, 0.011); k.paint(T, at(cyl(0.06, 0.055, 0.03, 'y', 18), 0.05, 0.87, 0.55)); k.metal(T, at(cyl(0.024, 0.024, 0.01, 'y', 12), 0.05, 0.886, 0.55), '#0b0b0b');
  // spára a šrouby stropu, zvedací čepy
  { const p = arc(1.03, Math.PI / 2, Math.PI * 1.5, 24, 0, -0.18); p.forEach(([x, z], i) => { if (i % 1 === 0) k.bolt(T, x, 0.86, z, [0, 1, 0], 0.012); }); for (let i = 0; i < 9; i++) k.bolt(T, (i / 8 - 0.5) * 1.5, 0.86, 0.98, [0, 1, 0], 0.013); groove(k, T, [-0.98, 0.861, 0.45], [0.98, 0.861, 0.45], 0.008); }
  for (const a of [1.15, -1.15, Math.PI]) { const [x, , z] = side(a, 0, 1.1); k.paint(T, at(cyl(0.05, 0.05, 0.09, 'z', 16), x, 0.72, z, 0, a * D)); k.paint(T, at(cyl(0.07, 0.07, 0.025, 'z', 16), x + Math.sin(a) * 0.055, 0.72, z + Math.cos(a) * 0.055, 0, a * D)); }
  // únikový poklop vpravo vzadu, střílna vlevo
  { const a = -2.27, [x, , z] = side(a, 0, 1.125); k.paint(T, at(cyl(0.235, 0.225, 0.06, 'z', 34), x, 0.45, z, 0, a * D)); k.metal(T, at(ring(0.238, 0.007, 'z', 34), x - Math.sin(a) * 0.02, 0.45, z - Math.cos(a) * 0.02, 0, a * D), GROOVE); k.paint(T, at(box(0.3, 0.05, 0.06, 0.012), x + Math.sin(a) * 0.02, 0.2, z + Math.cos(a) * 0.02, 0, a * D)); k.metal(T, at(cyl(0.02, 0.02, 0.34, 'x', 10), x + Math.sin(a) * 0.05, 0.2, z + Math.cos(a) * 0.05, 0, a * D)); }
  { const a = 2.27, [x, , z] = side(a, 0, 1.125); k.paint(T, at(cyl(0.12, 0.1, 0.07, 'z', 24), x, 0.45, z, 0, a * D)); k.metal(T, at(cyl(0.024, 0.024, 0.01, 'z', 12), x + Math.sin(a) * 0.037, 0.45, z + Math.cos(a) * 0.037, 0, a * D), '#070707'); }
  // schránka: dvě víka, panty, přezky, konzoly
  for (const s of [-1, 1]) { const a = Math.PI + s * 0.31, lid = [...arc(1.44, Math.PI + s * 0.015, Math.PI + s * 0.59, 7, 0, -0.18), ...arc(1.13, Math.PI + s * 0.59, Math.PI + s * 0.015, 7, 0, -0.18)]; k.paint(T, loft([{ y: 0.662, pts: lid }, { y: 0.684, pts: lid }], 0.4)); for (const o of [-0.17, 0.17]) { const q = a + o, X = Math.sin(q), Z = Math.cos(q); k.metal(T, at(box(0.05, 0.1, 0.014), X * 1.432, 0.61, -0.18 + Z * 1.432, 0, q * D), '#5a574e'); k.metal(T, at(ring(0.018, 0.005, 'z', 10), X * 1.442, 0.585, -0.18 + Z * 1.442, 0, q * D)); k.metal(T, at(cyl(0.012, 0.012, 0.1, 'x', 8), X * 1.15, 0.692, -0.18 + Z * 1.15, 0, q * D)); } const X = Math.sin(a), Z = Math.cos(a); k.paint(T, at(box(0.34, 0.2, 0.012), X * 1.417, 0.41, -0.18 + Z * 1.417, 0, a * D)); }
  // držáky náhradních článků a šrouby ložiska věže
  k.both((s) => { for (const z of [0.08, 0.52]) k.paint(T, at(box(0.09, 0.8, 0.025), s * 1.14, 0.43, z, 0, 0)); for (let i = 0; i < 16; i++) { const a = s * (0.55 + i * 0.155); k.bolt(T, Math.sin(a) * 1.122, 0.09, -0.18 + Math.cos(a) * 1.122, [Math.sin(a), 0, Math.cos(a)], 0.014); } });
}

function gunDetail(k) {
  // binokulární zaměřovač, spřažený kulomet, zesílení, zvedací oka, šrouby
  for (const x of [0.5, 0.585]) { k.metal(G, at(cyl(0.02, 0.02, 0.012, 'z', 14), x, 0.08, 0.166), '#060606'); k.paint(G, at(ring(0.027, 0.008, 'z', 16), x, 0.08, 0.165)); }
  k.paint(G, at(cyl(0.07, 0.055, 0.06, 'z', 22), -0.54, 0.04, 0.18)); k.metal(G, at(cyl(0.021, 0.018, 0.26, 'z', 10), -0.54, 0.04, 0.3), C.dark); k.metal(G, at(cyl(0.024, 0.024, 0.03, 'z', 10), -0.54, 0.04, 0.43), '#262623');
  for (const s of [-1, 1]) { k.paint(G, at(cyl(0.032, 0.032, 0.09, 'y', 14), s * 0.56, 0.36, 0.07)); k.paint(G, at(cyl(0.046, 0.046, 0.02, 'y', 14), s * 0.56, 0.41, 0.07)); for (const v of [-0.25, 0.25]) for (const x of [0.46, 0.7]) k.bolt(G, s * x, v, 0.16, [0, 0, 1], 0.02); for (const v of [-0.16, 0.16]) k.bolt(G, s * 0.32, v, 0.24, [0, 0, 1], 0.02); }
  k.paint(G, at(box(1.5, 0.035, 0.24, 0.01), 0, 0.34, 0.04)); k.paint(G, at(ring(0.258, 0.012, 'z', 34), 0, 0, 0.2)); for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.39; k.bolt(G, Math.sin(a) * 0.222, Math.cos(a) * 0.222, 0.42, [Math.sin(a), Math.cos(a), 0.25], 0.017); }
  for (const z of [0.7, 1.47]) k.metal(B, at(ring(z < 1 ? 0.13 : 0.112, 0.005, 'z', 30), 0, 0, z), '#2a2925'); for (let i = 0; i < 4; i++) k.metal(B, at(box(0.02, 0.012, 0.05), Math.sin(i * 1.571 + 0.785) * 0.095, Math.cos(i * 1.571 + 0.785) * 0.095, 3.48, 0, 0, -(i * 90 + 45)), '#3a3833'); k.metal(B, at(box(0.006, 0.02, 0.006), 0, 0.137, 3.97), '#8a8578');
}
