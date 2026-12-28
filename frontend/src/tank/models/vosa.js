// LT-3 Vosa: hranatá nýtovaná korba, vysoká kabina, soudkovitá věžička, kola ve dvojicích.
import * as THREE from 'three';
import { box, cyl, prism, at, C } from '../kit.js';
export const paint = { seed: 88, style: 'blob', colors: ['#6b6f42', '#8a7a48', '#5a4632'], mud: '#67543a' };

export function build(k) {
  const H = 'hull', T = 'turret', G = 'gun';
  k.paint(H, prism([[1.95, 0.36], [2.22, 0.62], [2.12, 0.86], [1.15, 1.0], [0.98, 1.42], [-0.95, 1.42], [-1.35, 1.2], [-2.1, 1.08], [-2.2, 0.45]], 1.34, 0.015));
  k.paint(H, at(prism([[1.0, 0.92], [0.92, 1.41], [-0.92, 1.41], [-1.0, 0.92]], 2.0, 0.015), 0, 0, 0));
  // řady nýtů po hranách plátů
  for (const y of [0.98, 1.36]) { k.bolts(H, [-0.9, y, 1.0 - (y - 0.92) * 0.16], [0.9, y, 1.0 - (y - 0.92) * 0.16], 12, 0.02); k.both((s) => k.bolts(H, [s * 1.0, y, 0.85], [s * 1.0, y, -0.85], 10, 0.02)); }
  k.bolts(H, [-0.6, 0.72, 2.18], [0.6, 0.72, 2.18], 8, 0.02); k.bolts(H, [-0.6, 0.9, 1.9], [0.6, 0.9, 1.9], 8, 0.02);
  // průzory a kulomet v kabině
  k.metal(H, at(box(0.34, 0.05, 0.03), 0.42, 1.24, 0.985, -9), '#0b0b0b'); k.paint(H, at(box(0.46, 0.05, 0.12, 0.01), 0.42, 1.31, 1.0, 20));
  k.paint(H, at(new THREE.SphereGeometry(0.14, 14, 10), -0.42, 1.2, 0.98)); k.metal(H, at(cyl(0.028, 0.02, 0.5, 'z', 8), -0.42, 1.2, 1.24), C.dark);
  k.both((s) => {
    k.paint(H, at(box(0.36, 0.025, 4.0, 0.008), s * 0.9, 0.9, -0.1)); k.paint(H, at(box(0.36, 0.025, 0.42, 0.008), s * 0.9, 0.82, 2.04, 24)); k.paint(H, at(box(0.36, 0.025, 0.3, 0.008), s * 0.9, 0.83, -2.22, -28));
    k.headlight(H, s * 0.86, 1.06, 1.72, 0.09, false); k.hook(H, s * 0.45, 0.55, 2.14); k.metal(H, at(box(0.02, 0.05, 0.24), s * 1.005, 1.22, 0.35), '#0b0b0b');
  });
  k.exhaust(H, -0.86, 1.06, -1.55, 0.7, 0.075); k.toolbox(H, 0.9, 0.91, -1.6, 0.3, 0.2, 0.6); k.grille(H, 0, 1.17, -1.7, 1.0, 0.6, 7, -6); k.shovel(H, 0.92, 0.94, 1.1, 0.6);
  k.metal(H, at(cyl(0.02, 0.02, 0.9, 'z', 6), -0.95, 0.94, 0.9), C.steel); k.jerrycan(H, 0.3, 0.66, -2.26); k.jerrycan(H, -0.3, 0.66, -2.26);
  // věž z ohýbaného plechu s kopulí a zářezem
  k.paint(T, at(cyl(0.72, 0.64, 0.56, 'y', 28), 0, 0.3, 0)); k.paint(T, at(cyl(0.64, 0.5, 0.07, 'y', 28), 0, 0.61, 0)); for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283; k.bolts(T, [Math.sin(a) * 0.715, 0.09, Math.cos(a) * 0.715], [Math.sin(a) * 0.715, 0.09, Math.cos(a) * 0.715], 1, 0.018); }
  k.cupola(T, 0.2, 0.62, -0.22, 0.22, 0.2, 5); k.periscope(T, -0.26, 0.62, 0.16); k.both((s) => k.metal(T, at(box(0.03, 0.05, 0.18), s * 0.67, 0.4, 0.1), '#0b0b0b')); k.antenna(T, -0.35, 0.56, -0.42, 1.5);
  k.decal(T, 0.68, 0.24, -0.2, 107, 7, 0.32); k.decal(T, -0.68, 0.24, -0.2, -107, 7, 0.32);
  // tenké dělo s obnaženým vratníkem
  k.paint(G, at(box(0.52, 0.36, 0.16, 0.05), 0, 0, 0.1)); k.paint(G, at(cyl(0.055, 0.055, 0.5, 'z', 12), 0, 0.12, 0.38)); k.metal(G, at(cyl(0.022, 0.022, 0.42, 'z', 8), -0.17, 0, 0.36), C.dark);
  k.barrel([[0.15, 0.065], [0.7, 0.058], [0.71, 0.04], [1.9, 0.033]]); k.barrel([[1.88, 0.045], [1.99, 0.045]]); k.bore(1.99, 0.022);
  return { trackX: 0.9, trackWidth: 0.3, pitch: 0.11, sag: 0.05,
    wheels: [...[1.35, 0.93, 0.34, -0.08, -0.67, -1.09].map((z) => ({ kind: 'road', r: 0.21, y: 0.28, z })), ...[0.75, -0.55].map((z) => ({ kind: 'return', r: 0.08, y: 0.72, z })), { kind: 'drive', r: 0.25, y: 0.56, z: 1.9 }, { kind: 'idler', r: 0.23, y: 0.5, z: -1.86 }],
    styles: { road: 'double', return: 'roller', drive: 'sprocket', idler: 'spoke' } };
}
