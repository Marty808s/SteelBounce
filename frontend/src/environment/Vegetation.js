// Stromy, keře, kameny a tráva. Vše instancované; stromy mají dvě úrovně detailu.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from '../utils/math.js';
import { patchSnow, snowy } from '../utils/snow.js';
import { canvasTexture, surfaceTile, rgb } from '../utils/textures.js';
import { Noise2D } from '../utils/math.js';

// ---------- textury listoví (kreslené na canvas) ----------
const leafTex = {
  smrk: () => canvasTexture(256, 256, (g) => {
    const r = makeRng(5);
    const twig = (x, y, a, len, w) => {
      g.strokeStyle = '#4a3a28'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
      for (let t = 0; t < 1; t += 0.022) for (const s of [-1, 1]) {
        const px = x + Math.cos(a) * len * t, py = y + Math.sin(a) * len * t, na = a + s * (0.7 + r() * 0.35), nl = 11 * (1.1 - t * 0.5);
        const c = 70 + r() * 62; g.strokeStyle = `rgb(${c * 0.52},${c * 0.82},${c * 0.42})`; g.lineWidth = 2.9; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(na) * nl, py + Math.sin(na) * nl); g.stroke();
      }
    };
    twig(128, 8, Math.PI / 2, 240, 5);
    for (let t = 0.05; t < 0.92; t += 0.075) for (const s of [-1, 1]) twig(128, 8 + 240 * t, Math.PI / 2 - s * (0.85 + r() * 0.15), 116 * (1 - t * 0.72), 3);
  }),
  list: (hue) => canvasTexture(512, 512, (g) => { // větvička s jednotlivými listy, nepravidelný okraj
    const r = makeRng(9), leaf = (x, y, a, s, k) => {
      g.save(); g.translate(x, y); g.rotate(a); const c = hue.map((h) => h * k), gr = g.createLinearGradient(0, -s * 0.5, 0, s * 0.5); gr.addColorStop(0, `rgb(${c[0] * 1.08},${c[1] * 1.06},${c[2]})`); gr.addColorStop(1, `rgb(${c[0] * 0.9},${c[1] * 0.92},${c[2] * 0.94})`); g.fillStyle = gr;
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * 0.45, -s * 0.48, s, 0); g.quadraticCurveTo(s * 0.45, s * 0.48, 0, 0); g.fill(); g.strokeStyle = `rgba(${c[0] * 1.15},${c[1] * 1.15},${c[2] * 1.1},.35)`; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(s * 0.9, 0); g.stroke(); g.restore();
    };
    const twigs = []; for (let i = 0; i < 15; i++) { const a = i / 15 * 6.28 + r() * 0.35, l = 120 + r() * 118; twigs.push([a, l]); g.strokeStyle = '#4c3d2b'; g.lineWidth = 4; g.beginPath(); g.moveTo(256, 256); g.quadraticCurveTo(256 + Math.cos(a + 0.2) * l * 0.5, 256 + Math.sin(a + 0.2) * l * 0.5, 256 + Math.cos(a) * l, 256 + Math.sin(a) * l); g.stroke(); }
    for (let layer = 0; layer < 3; layer++) for (const [a, l] of twigs) for (let t = 0.12; t < 1.02; t += 0.05) for (const s of [-1, 1]) { if (r() < 0.12) continue; const q = a + 0.2 * (1 - t), x = 256 + Math.cos(q) * l * t + (r() - 0.5) * 26, y = 256 + Math.sin(q) * l * t + (r() - 0.5) * 26; leaf(x, y, a + s * (0.5 + r() * 0.8), 14 + r() * 12, 0.68 + layer * 0.13 + r() * 0.24); }
  }),
  /** Chomáče borového jehličí */
  borovice: () => canvasTexture(256, 256, (g) => {
    const r = makeRng(41); g.lineCap = 'round'; const tuft = (x, y, s, k) => { for (let i = 0; i < 46; i++) { const a = r() * 6.283, l = s * (0.6 + r() * 0.45), c = (74 + r() * 56) * k; g.strokeStyle = `rgb(${c * 0.72},${c * 0.95},${c * 0.6})`; g.lineWidth = 2.1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.92); g.stroke(); } };
    const P = []; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + r() * 0.4, l = 52 + r() * 44, x = 128 + Math.cos(a) * l, y = 128 + Math.sin(a) * l; g.strokeStyle = '#6b4a32'; g.lineWidth = 4; g.beginPath(); g.moveTo(128, 128); g.lineTo(x, y); g.stroke(); P.push([x, y], [128 + (x - 128) * 0.55, 128 + (y - 128) * 0.55]); } P.forEach(([x, y], i) => tuft(x, y, 27, 0.78 + (i % 3) * 0.16)); tuft(128, 128, 30, 1);
  }),
  palma: () => canvasTexture(128, 256, (g) => {
    const r = makeRng(3); g.strokeStyle = '#8a7a48'; g.lineWidth = 5; g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 250); g.stroke();
    for (let y = 6; y < 246; y += 4) for (const s of [-1, 1]) { const l = 58 * Math.sin(Math.min(1, (y + 14) / 90) * 1.57) * (1 - (y / 256) ** 4 * 0.6), c = 95 + r() * 50; g.strokeStyle = `rgb(${c * 0.75},${c * 0.92},${c * 0.42})`; g.lineWidth = 3.2; g.beginPath(); g.moveTo(64, y); g.lineTo(64 + s * l, y + 20 + r() * 8); g.stroke(); }
  }),
  holy: () => canvasTexture(256, 256, (g) => { // bezlisté větve
    const r = makeRng(17); g.lineCap = 'round'; const br = (x, y, a, l, w) => { const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; g.strokeStyle = `rgb(${96 + w * 5},${82 + w * 5},${68 + w * 4})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); if (w > 1.6) for (let i = 0; i < 3; i++) br(x + (X - x) * (0.45 + i * 0.27), y + (Y - y) * (0.45 + i * 0.27), a + (r() - 0.5) * 1.9, l * (0.5 + r() * 0.25), w * 0.66); };
    for (let i = 0; i < 7; i++) br(128, 128, i / 7 * 6.28 + r(), 52, 6);
  }),
  /** Čtyři trsy vedle sebe: hustý, řídký s klasy, suchý a kvetoucí. Barvu stébel dává mapa, květy mají vlastní. */
  trava: () => canvasTexture(1024, 256, (g) => {
    const r = makeRng(12), W = 256, H = 256;
    for (let k = 0; k < 4; k++) {
      const X = k * W, n = [92, 54, 60, 62][k]; g.save(); g.beginPath(); g.rect(X + 2, 0, W - 4, H); g.clip();
      for (let i = 0; i < n; i++) {
        const q = (r() + r()) - 1, x = X + 128 + q * 112, back = i < n * 0.45, h = (70 + r() * 165) * (1 - q * q * 0.45) * (k === 2 ? 0.85 : 1), b = q * 58 + (r() - 0.5) * 62, c = (back ? 118 : 168) + r() * (back ? 50 : 78), w = 1.5 + r() * 2.5, y = H - h, dry = r() < (k === 2 ? 0.7 : 0.14);
        const T = dry ? [1.12, 1, 0.74] : [1, 1, 0.94], col = (m) => `rgb(${c * m * T[0]},${c * m * T[1]},${c * m * T[2]})`, gr = g.createLinearGradient(0, H, 0, y); gr.addColorStop(0, col(0.52)); gr.addColorStop(0.35, col(0.8)); gr.addColorStop(1, col(1.06));
        g.fillStyle = gr; g.beginPath(); g.moveTo(x - w, H); g.bezierCurveTo(x - w * 0.8, H - h * 0.45, x + b * 0.35 - w * 0.5, H - h * 0.8, x + b, y); g.bezierCurveTo(x + b * 0.35 + w * 0.7, H - h * 0.78, x + w, H - h * 0.42, x + w, H); g.fill();
        if (k === 1 && !back && r() < 0.5) { g.save(); g.translate(x + b, y); g.rotate(b * 0.012); for (let e = 0; e < 8; e++) for (const s of [-1, 1]) { g.fillStyle = `rgb(${205 + r() * 40},${188 + r() * 30},${140 + r() * 20})`; g.beginPath(); g.ellipse(s * 2.6, e * 4.4 + 4, 1.9, 3.6, s * 0.5, 0, 7); g.fill(); } g.restore(); }
        if (k === 3 && !back && r() < 0.62) { const p = [['#f4f1e4', '#e2b632'], ['#e8c53a', '#b98a1c'], ['#c8463a', '#2a1a18'], ['#8f9fd8', '#e8e2c8']][r() * 4 | 0], s = 6 + r() * 5; for (let e = 0; e < 8; e++) { const a = e / 8 * 6.283; g.fillStyle = p[0]; g.beginPath(); g.ellipse(x + b + Math.cos(a) * s * 0.62, y + 6 + Math.sin(a) * s * 0.42, s * 0.42, s * 0.26, a, 0, 7); g.fill(); } g.fillStyle = p[1]; g.beginPath(); g.arc(x + b, y + 6, s * 0.28, 0, 7); g.fill(); }
      }
      g.restore();
    }
  }),
};

// ---------- geometrie stromů ----------
const prep = (g) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; };
const M = (x, y, z, rx, ry, rz, order = 'YXZ') => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, order)), new THREE.Vector3(1, 1, 1));
/** Normály listů míří od středu koruny – koruna pak vypadá jako objem, ne jako plochy. */
const puff = (g, cx, cy, cz, k = 0.8) => { const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.set(p.getX(i) - cx, (p.getY(i) - cy) * k, p.getZ(i) - cz).normalize(); v.y += 0.25; v.normalize(); n.setXYZ(i, v.x, v.y, v.z); } return g; };
const limb = (a, b, r0, r1, seg = 6) => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r1, r0, d.length(), seg, 1, true);
  g.applyMatrix4(new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))); return prep(g);
};
const SPECIES = {
  smrk(far) {
    const r = makeRng(2), L = [], W = [limb([0, 0, 0], [0, 9.6, 0], 0.26, 0.05, far ? 5 : 8)], rows = far ? 9 : 24;
    for (let i = 0; i < rows; i++) {
      const t = i / (rows - 1), y0 = 1.1 + t * 8.4, len0 = 3.0 * (1 - t) ** 0.85 + 0.42, n = far ? 6 : Math.round(7 - t * 2.5);
      for (let k = 0; k < n; k++) {
        const len = len0 * (far ? 0.95 + r() * 0.1 : 0.7 + r() * 0.48), y = y0 + (far ? 0 : (r() - 0.5) * 0.4), g = new THREE.PlaneGeometry(len * (far ? 1.5 : 0.85), len, far ? 1 : 2, far ? 1 : 3); g.translate(0, -len / 2, 0);
        const p = g.attributes.position; for (let q = 0; q < p.count; q++) { const d = -p.getY(q) / len; p.setZ(q, -Math.abs(p.getX(q)) * 0.35 + d * d * 0.3 * len); }
        g.applyMatrix4(M(0, y, 0, -1.2 + t * 0.4 + (r() - 0.5) * (far ? 0.16 : 0.42), k / n * 6.283 + i * 1.7 + r() * 0.3, 0)); L.push(prep(g));
      }
    }
    const leaf = puff(mergeGeometries(L), 0, 3.5, 0, 0.45), P = leaf.attributes.position, col = new Float32Array(P.count * 3); // u kmene je tma
    for (let i = 0; i < P.count; i++) { const R = 3.2 * Math.max(0.12, 1 - (P.getY(i) - 0.6) / 9.6), v = 0.38 + 0.78 * Math.min(1, Math.hypot(P.getX(i), P.getZ(i)) / R); col.fill(v, i * 3, i * 3 + 3); }
    leaf.setAttribute('color', new THREE.BufferAttribute(col, 3)); return { wood: mergeGeometries(W), leaf };
  },
  /** Borovice: vysoký holý kmen a plochá rozeklaná koruna, pod kterou je vidět */
  borovice(far) {
    const r = makeRng(23), top = 13.2, W = [limb([0, -0.3, 0], [0.05, 1, 0], 0.36, 0.27, far ? 5 : 9), limb([0.05, 0.95, 0], [0.16, 7.4, 0.08], 0.27, 0.2, far ? 5 : 9), limb([0.16, 7.3, 0.08], [0.02, top - 0.6, -0.06], 0.2, 0.05, far ? 4 : 7)], L = [], cy = 11;
    if (!far) for (let i = 0; i < 6; i++) { const a = i * 2.4 + 1, y = 3.4 + i * 0.75; W.push(limb([0.1, y, 0], [Math.cos(a) * (0.7 + r() * 0.6), y + 0.1 + r() * 0.3, Math.sin(a) * (0.7 + r() * 0.6)], 0.045, 0.012, 4)); } // suché pahýly
    const n = far ? 8 : 13; for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, a = i * 2.399, y = 8.3 + t * 4.7, R = (2.5 - Math.abs(t - 0.42) * 2.6) * (0.75 + r() * 0.4), c = [Math.cos(a) * R, y + R * 0.18, Math.sin(a) * R]; if (!far) W.push(limb([0.1, y - 0.5, 0], [c[0] * 0.85, c[1] - 0.1, c[2] * 0.85], 0.085, 0.025, 5));
      const m = far ? 2 : 8; for (let j = 0; j < m; j++) { const b = j * 2.399 + i, w = far ? 0.2 : Math.sqrt((j + 0.5) / m), s = far ? 2.5 : 1.45 + r() * 0.5, g = new THREE.PlaneGeometry(s, s); g.applyMatrix4(M(c[0] + Math.cos(b) * w * 1.05, c[1] + (r() - 0.5) * 0.7, c[2] + Math.sin(b) * w * 1.05, -1.25 + (r() - 0.5) * 1.5, r() * 6.28, r() * 6.28)); L.push(prep(g)); }
    }
    const leaf = puff(mergeGeometries(L), 0, cy - 1.4, 0, 0.8), P = leaf.attributes.position, col = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { const v = Math.min(1.25, 0.5 + 0.26 * Math.hypot(P.getX(i), P.getZ(i)) + 0.09 * (P.getY(i) - cy + 1.5)); col.fill(v, i * 3, i * 3 + 3); }
    leaf.setAttribute('color', new THREE.BufferAttribute(col, 3)); return { wood: mergeGeometries(W), leaf };
  },
  holy(far) { return broad(far, 71, 8.2, 2.5, 0.2, 17); },
  buk(far) { return broad(far, 31, 8.4, 3.1, 0.3, 26); },
  briza(far) { return broad(far, 55, 8.8, 2.1, 0.17, 19); },
  suchy(far) {
    const r = makeRng(8), W = [limb([0, 0, 0], [0.2, 1.9, 0.1], 0.2, 0.13)], tips = [];
    for (let i = 0; i < (far ? 4 : 7); i++) { const a = i / 7 * 6.28 + r(), b = [Math.cos(a) * 1.4, 3 + r() * 1.3, Math.sin(a) * 1.4]; W.push(limb([0.2, 1.8, 0.1], b, 0.1, 0.035, 5)); tips.push(b); if (!far) W.push(limb(b, [b[0] * 1.7, b[1] + 0.5 + r() * 0.4, b[2] * 1.7], 0.035, 0.01, 4)); }
    const L = []; for (const b of tips) for (let k = 0; k < (far ? 1 : 3); k++) { const g = new THREE.PlaneGeometry(2, 1.6); g.applyMatrix4(M(b[0] * 1.25 + r() - 0.5, b[1] + 0.35 + r() * 0.4, b[2] * 1.25 + r() - 0.5, -1.2 + r() * 0.8, r() * 6.28, 0)); L.push(prep(g)); }
    return { wood: mergeGeometries(W), leaf: puff(mergeGeometries(L), 0, 2.6, 0) };
  },
  palma(far) {
    const r = makeRng(4), W = []; let p = [0, 0, 0];
    for (let i = 0; i < 6; i++) { const q = [p[0] + 0.05 * i, p[1] + 1.1, p[2] + 0.03 * i]; W.push(limb(p, q, 0.22 - i * 0.015, 0.2 - i * 0.015, 7)); p = q; }
    const L = [], n = far ? 8 : 15;
    for (let k = 0; k < n; k++) { const g = new THREE.PlaneGeometry(1.1, 3.4, 2, far ? 2 : 5); g.translate(0, -1.7, 0); const a = g.attributes.position; for (let q = 0; q < a.count; q++) { const d = -a.getY(q) / 3.4; a.setZ(q, -Math.abs(a.getX(q)) * 0.4 - d * d * 1.7); } g.applyMatrix4(M(p[0], p[1], p[2], -1.9 + (k % 3) * 0.36 + r() * 0.1, k / n * 6.283 * 2.4, 0)); L.push(prep(g)); }
    return { wood: mergeGeometries(W), leaf: puff(mergeGeometries(L), p[0], p[1] - 1.5, p[2]) };
  },
};
/** Koruna z několika větví: každá nese vlastní chomáče listí, mezi nimi je vidět nebe. */
function broad(far, seed, h, rad, tr, clumps) {
  const r = makeRng(seed), W = [limb([0, -0.3, 0], [0.02, 0.5, 0], tr * 1.7, tr, far ? 5 : 9), limb([0.02, 0.45, 0], [0.1, h * 0.55, 0], tr, tr * 0.55, far ? 5 : 9)], L = [], cy = h * 0.66, boughs = Math.max(6, Math.round(clumps / 3));
  for (let i = 0; i < boughs; i++) {
    const a = i * 2.399 + r() * 0.5, y = 1 - (i + 0.5) / boughs * 1.7, q = Math.sqrt(Math.max(0.05, 1 - Math.min(1, Math.abs(y)) ** 2)), k = 0.66 + r() * 0.3, c = [Math.cos(a) * q * rad * k, cy + y * h * 0.31 * k, Math.sin(a) * q * rad * k], R = rad * (0.42 + r() * 0.16), root = [0.06, h * (0.26 + r() * 0.24), 0];
    if (!far) { const mid = [c[0] * 0.5 + root[0], (c[1] + root[1]) * 0.5 - 0.15, c[2] * 0.5]; W.push(limb(root, mid, tr * 0.42, tr * 0.24, 5), limb(mid, [mid[0] + (c[0] - mid[0]) * 0.8, mid[1] + (c[1] - mid[1]) * 0.8, mid[2] + (c[2] - mid[2]) * 0.8], tr * 0.24, 0.03, 4)); }
    const n = far ? 2 : 11;
    for (let j = 0; j < n; j++) {
      const b = j * 2.399 + i, e = 1 - (j + 0.5) / n * 2, w = Math.sqrt(1 - e * e), m = far ? 0.3 : 0.55 + r() * 0.45, p = [c[0] + Math.cos(b) * w * R * m, c[1] + e * R * 0.72 * m, c[2] + Math.sin(b) * w * R * m], s = R * (far ? 2.1 : 1.02) * (0.85 + r() * 0.35);
      const g = new THREE.PlaneGeometry(s, s); g.applyMatrix4(M(p[0], p[1], p[2], (r() - 0.5) * 2.2, r() * 6.28, r() * 6.28)); L.push(prep(g));
    }
  }
  const leaf = puff(mergeGeometries(L), 0, cy - 0.6, 0), P = leaf.attributes.position, col = new Float32Array(P.count * 3); // uvnitř a dole je koruna tmavší
  for (let i = 0; i < P.count; i++) { const d = Math.hypot(P.getX(i) / rad, (P.getY(i) - cy) / (h * 0.34), P.getZ(i) / rad), v = Math.min(1.3, 0.48 + 0.7 * Math.min(1.1, d) + 0.16 * Math.max(-0.6, Math.min(1, (P.getY(i) - cy) / (h * 0.3)))); col.fill(v, i * 3, i * 3 + 3); }
  leaf.setAttribute('color', new THREE.BufferAttribute(col, 3)); return { wood: mergeGeometries(W), leaf };
}

const texCache = new Map();
const cached = (key, make) => { if (!texCache.has(key)) texCache.set(key, make()); return texCache.get(key); }; // sdílené mezi zápasy

function leafMaterial(tex, wind, sway, shaded = false) {
  const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: shaded, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = wind;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      float ph = instanceMatrix[3].x*.31+instanceMatrix[3].z*.23;
      transformed.xz += ${sway.toFixed(3)}*position.y*vec2(sin(uT*1.4+ph)+.4*sin(uT*3.3+position.x*2.),cos(uT*1.1+ph));
      #endif`);
    // s dálkou alfa v mipmapách slábne – dorovnáme ji, aby koruny neřídly
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      vec2 tx = vMapUv*${tex.image.width}.; float lod = max(0., .5*log2(max(dot(dFdx(tx),dFdx(tx)),dot(dFdy(tx),dFdy(tx)))));
      diffuseColor.a *= 1. + lod*.55;
      { float cd = length(vViewPosition); if (cd < 13. && fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))) > smoothstep(6., 13., cd)) discard; } // listí těsně před kamerou nezakrývá výhled`);
    // list prosvítá: normála se neotáčí podle strany plochy
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    // proti slunci listí prosvítá
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { vec3 sd = directionalLights[0].direction; float tr = pow(max(dot(normalize(vViewPosition), -sd), 0.), 3.) * .5 + max(dot(-normal, sd), 0.) * .16; reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.02, 1.04, .66) * directionalLights[0].color * tr * .24; }
      reflectedLight.directSpecular *= .12; reflectedLight.indirectSpecular *= .3;
      #endif
      reflectedLight.indirectDiffuse *= vec3(1.6, 1.45, 1.5); // světlo rozptýlené mezi listy`);
    patchSnow(s, true);
  };
  return m;
}
/** Skála: textura ze tří směrů ve skutečném měřítku, v prohlubních tma, nahoře lišejník */
function stone(t, m) {
  m.onBeforeCompile = (s) => {
    s.uniforms.tK = { value: t.map }; s.uniforms.tKN = { value: t.normalMap };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vK; varying vec3 vKN; varying float vKR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nmat3 kI = mat3(instanceMatrix); vK = kI*position + instanceMatrix[3].xyz*.37; vKN = normalize(kI*normal); vKR = length(position);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vK; varying vec3 vKN; varying float vKR; uniform sampler2D tK,tKN; vec3 kW;')
      .replace('#include <map_fragment>', `kW = pow(abs(normalize(vKN)), vec3(6.)); kW /= kW.x+kW.y+kW.z;
        vec3 k1 = texture2D(tK,vK.zy*.42).rgb*kW.x + texture2D(tK,vK.xz*.42).rgb*kW.y + texture2D(tK,vK.xy*.42).rgb*kW.z, k2 = texture2D(tK,vK.zy*.09).rgb*kW.x + texture2D(tK,vK.xz*.09).rgb*kW.y + texture2D(tK,vK.xy*.09).rgb*kW.z;
        float lich = smoothstep(.30,.46,k2.g)*smoothstep(.1,.75,normalize(vKN).y); vec3 kc = k1*(.55+k2.g*1.5)*mix(.55,1.12,smoothstep(.62,.96,vKR)); diffuseColor.rgb *= mix(kc, kc*vec3(.86,.98,.62)*1.1, lich*.55);`)
      .replace('#include <normal_fragment_maps>', `{ vec3 a = texture2D(tKN,vK.zy*.42).xyz*2.-1., b = texture2D(tKN,vK.xz*.42).xyz*2.-1., c = texture2D(tKN,vK.xy*.42).xyz*2.-1.; vec3 wn = normalize(normalize(vKN) + (vec3(0.,a.y,a.x)*kW.x + vec3(b.x,0.,b.y)*kW.y + vec3(c.x,c.y,0.)*kW.z)*1.1); normal = normalize((viewMatrix*vec4(wn,0.)).xyz); }`);
    patchSnow(s);
  };
  return m;
}
const LEAF = { smrk: () => leafTex.smrk(), buk: () => leafTex.list([92, 110, 52]), briza: () => leafTex.list([128, 140, 72]), suchy: () => leafTex.list([140, 134, 78]), palma: () => leafTex.palma(), borovice: () => leafTex.borovice(), holy: () => leafTex.holy() };

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0), _a = new THREE.Vector3(), _sph = new THREE.Sphere();

export class Vegetation {
  constructor(scene, data, quality, trace = null) {
    this.data = data; this.trace = trace; this.group = new THREE.Group(); scene.add(this.group);
    this.wind = { value: 0 }; this.near = quality.treeNear; this.timer = 0; this.falling = [];
    this.trees = [...data.trees, ...data.decor.filter((_, i) => i % 10 < (quality.decor ?? 1) * 10)];
    const bark = surfaceTile('bark'), kinds = {};
    for (const t of this.trees) { t.color = 0.82 + ((t.x * 12.9 + t.z * 78.2) % 1 + 1) % 1 * 0.36; (kinds[t.kind] ||= []).push(t); }
    this.sets = Object.entries(kinds).map(([kind, list]) => {
      const wood = new THREE.MeshStandardMaterial({ map: bark.map, normalMap: bark.normalMap, roughness: 1, color: kind === 'briza' ? '#ffffff' : '#b8a68c' });
      if (kind === 'borovice') wood.color.set('#c9a58a').multiplyScalar(1.3); if (kind === 'briza') { wood.color.setRGB(2.2, 2.2, 2.05); }
      const leaf = leafMaterial(cached(kind, LEAF[kind]), this.wind, kind === 'smrk' ? 0.006 : kind === 'borovice' ? 0.005 : 0.011, ['buk', 'briza', 'holy', 'smrk', 'borovice'].includes(kind));
      const mk = (far) => { const g = SPECIES[kind](far); return [[g.wood, wood], [g.leaf, leaf]].map(([geo, mat]) => { const m = new THREE.InstancedMesh(geo, mat, list.length); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.count = 0; m.castShadow = !far; m.receiveShadow = !far; m.frustumCulled = false; this.group.add(m); return m; }); };
      return { kind, list, nearM: mk(false), farM: mk(true) };
    });
    this.#bushes(data, quality); this.#rocks(data, quality.rock ?? 9); this.data = data; this.view = quality.view || 1; if (quality.grass > 0) this.#grass(data, quality);
  }

  fell(index, dx, dz) {
    const t = this.trees[index]; if (!t || t.fall) return;
    const l = Math.hypot(dx, dz) || 1; t.fall = { a: 0.02, v: 0.5, ax: dz / l, az: -dx / l }; this.falling.push(t);
  }

  #matrix(t) {
    _q.setFromAxisAngle(_y, t.rot);
    if (t.fall) _q.premultiply(_q2.setFromAxisAngle(_a.set(t.fall.ax, 0, t.fall.az), t.fall.a));
    return _m.compose(_p.set(t.x, t.y, t.z), _q, _s.setScalar(t.scale));
  }

  update(dt, camera, frustum) {
    this.wind.value += dt;
    for (const t of this.falling) { const f = t.fall; f.v += Math.sin(Math.min(f.a, 1.5)) * 3.2 * dt; f.a += f.v * dt; if (f.a > 1.47) { f.a = 1.47; f.v = 0; f.done = true; } }
    const moving = this.falling.length > 0; this.falling = this.falling.filter((t) => !t.fall.done);
    this.timer -= dt;
    if (this.timer <= 0 || moving) { this.timer = 0.12; this.rebuild(camera, frustum); }
    if (this.grass) this.grassU.uCam.value.copy(camera.position);
  }

  /** Rozdělí stromy do blízké a vzdálené úrovně a vynechá ty mimo záběr. */
  rebuild(camera, frustum) {
    const c = camera.position, zoom = 50 / camera.fov, col = new THREE.Color();
    // zkrácený dohled skryje vzdálené keře a kameny; stromy a tanky zůstávají, aby nikdo neviděl skrz les
    for (const m of this.props || []) m.visible = this.view >= 1 || Math.hypot(m.boundingSphere.center.x - c.x, m.boundingSphere.center.z - c.z) - m.boundingSphere.radius < 320 * this.view * zoom;
    for (const s of this.sets) {
      let n = 0, f = 0;
      for (const t of s.list) {
        const d = Math.hypot(t.x - c.x, t.z - c.z);
        // blízké stromy necháváme i mimo záběr, vrhají do něj stín
        if (d > 45 && !frustum.intersectsSphere(_sph.set(_p.set(t.x, t.y + 6 * t.scale, t.z), 10 * t.scale))) continue;
        const near = d < this.near * zoom, arr = near ? s.nearM : s.farM, i = near ? n++ : f++;
        this.#matrix(t); { const h = ((t.x * 3.7 + t.z * 5.3) % 1 + 1) % 1 - 0.5; col.setRGB(t.color * (1 + h * 0.26), t.color, t.color * (1 - Math.abs(h) * 0.3)); }
        for (const m of arr) { m.setMatrixAt(i, _m); m.setColorAt(i, col); }
      }
      s.nearM.forEach((m) => { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; });
      s.farM.forEach((m) => { m.count = f; m.visible = f > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; });
    }
  }

  #bushes(data) {
    const r = makeRng(14), L = [], dry = !['udoli', 'hvozd'].includes(data.def.id);
    for (let i = 0; i < 11; i++) { const a = i * 2.4, g = new THREE.PlaneGeometry(1.25, 1.1); g.applyMatrix4(M(Math.cos(a) * 0.42 * (i % 3) / 2, 0.42 + r() * 0.3, Math.sin(a) * 0.42 * (i % 3) / 2, (r() - 0.5) * 0.9, a, 0)); L.push(prep(g)); }
    const geo = puff(mergeGeometries(L), 0, 0, 0), mat = leafMaterial(cached(`bush${dry}`, () => leafTex.list(dry ? [134, 124, 80] : [74, 88, 46])), this.wind, 0.02);
    this.#grid(data.bushes, geo, mat, (b) => _m.compose(_p.set(b.x, b.y - 0.1, b.z), _q.setFromAxisAngle(_y, b.rot), _s.set(b.s, b.s * 0.85, b.s)), true);
  }
  #rocks(data, detail) {
    const t = surfaceTile('rock', 512), mat = stone(t, new THREE.MeshStandardMaterial({ roughness: 0.93, color: new THREE.Color(data.def.look.ground.rock[1]).multiplyScalar(1.5) }));
    for (let v = 0; v < 3; v++) {
      const r = makeRng(70 + v), g0 = mergeVertices(prep(new THREE.IcosahedronGeometry(1, detail)).deleteAttribute('uv').deleteAttribute('normal'), 1e-3), p = g0.attributes.position, N = new Noise2D(70 + v), cuts = Array.from({ length: 17 }, () => ({ n: new THREE.Vector3(r() - 0.5, r() - 0.35, r() - 0.5).normalize(), d: 0.6 + r() * 0.3 })), q = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); for (const c of cuts) { const d = q.dot(c.n) - c.d; if (d > 0) q.addScaledVector(c.n, -d * 0.92); } const a = N.fbm(q.x * 1.7 + q.y * 1.1 + 4, q.z * 1.7 - q.y * 1.3, 4), b = 1 - Math.abs(N.fbm(q.x * 3.1 - q.y * 2.3, q.z * 3.1 + q.y * 2.7 + 9, 3)) * 2.4, lay = Math.sin((q.y + q.x * 0.22 + a * 0.35) * 13) * 0.012; q.multiplyScalar(1 + a * 0.2 + Math.min(0, b - 0.45) * 0.07 + lay); // hrboly, praskliny a vrstvy
        p.setXYZ(i, q.x * 1.12, q.y, q.z); }
      g0.computeVertexNormals();
      this.#grid(data.rocks.filter((k) => k.v === v), g0, mat, (k) => _m.compose(_p.set(k.x, k.y + k.s * 0.18, k.z), _q.setFromAxisAngle(_y, k.rot), _s.set(k.s, k.s * k.sy * 0.85, k.s)), true);
    }
  }
  /** Instance rozdělené do čtverců 150 m, aby fungovalo ořezání záběrem */
  #grid(list, geo, mat, fn, shadow) {
    const cells = new Map();
    for (const o of list) { const k = `${Math.floor(o.x / 150)},${Math.floor(o.z / 150)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(o); }
    for (const l of cells.values()) { const m = new THREE.InstancedMesh(geo, mat, l.length); l.forEach((o, i) => m.setMatrixAt(i, fn(o))); m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); (this.props ||= []).push(m); this.group.add(m); }
  }

  /** Trsy trávy kolem kamery; polohu, výšku i hustotu počítá grafická karta. Za hustým kruhem navazuje řidší tráva do dálky, trsy se po jednom vytrácejí, aby nebyla vidět hranice. */
  #grass(data, quality) {
    const { field, splat, splatN, def } = data;
    const hd = new Uint16Array(field.n * field.n); for (let i = 0; i < hd.length; i++) hd[i] = THREE.DataUtils.toHalfFloat(field.h[i]);
    const ht = new THREE.DataTexture(hd, field.n, field.n, THREE.RedFormat, THREE.HalfFloatType); ht.magFilter = ht.minFilter = THREE.LinearFilter; ht.needsUpdate = true;
    const sp = new THREE.DataTexture(splat, splatN, splatN); sp.magFilter = sp.minFilter = THREE.LinearFilter; sp.needsUpdate = true;
    this.grassU = { uCam: { value: new THREE.Vector3() }, uF: { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, 0, -1)) }, uHalf: { value: field.half }, tH: { value: ht }, tS: { value: sp }, uT: this.wind, uN: { value: field.n }, uD: { value: def.look.grass }, uWhite: { value: def.look.snow ? 1 : 0 }, uBloom: { value: !def.look.snow && def.look.grass >= 0.7 ? 1 : 0 }, uSunD: { value: new THREE.Vector3().setFromSphericalCoords(1, Math.PI / 2 - def.look.sun.elev * Math.PI / 180, def.look.sun.azim * Math.PI / 180) }, uA: { value: new THREE.Color(...rgb(def.look.grassTint[0]).map((c) => (c / 255) ** 2.2)) }, uB: { value: new THREE.Color(...rgb(def.look.grassTint[1]).map((c) => (c / 255) ** 2.2)) } };
    const layer = (n, R, far, coarse = false) => {
    const r = makeRng(coarse ? 8 : far ? 7 : 6), own = { uR: { value: R }, uIn: { value: coarse ? quality.far[1] * 0.9 : far ? quality.grassRange : 0 } };
    const a = prep(new THREE.PlaneGeometry(1.4, 0.72, 1, 2)), b = prep(new THREE.PlaneGeometry(1.4, 0.72, 1, 2)); a.translate(0, 0.34, 0); b.rotateY(Math.PI / 2.3); b.translate(0.12, 0.34, 0.1);
    // hrubé trsy až k obzoru: jediný široký list místo dvou jemných, stojí zlomek výkonu
    const wide = coarse && prep(new THREE.PlaneGeometry(1.4, 0.72)); if (wide) { wide.translate(0, 0.34, 0); wide.scale(3.4, 1.12, 3.4); }
    if (far) for (const p of [a, b]) p.scale(1.9, 1.05, 1.9); const base = wide || mergeGeometries([a, b]), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv); g.setAttribute('normal', base.attributes.normal);
    const o = new Float32Array(n * 4); for (let i = 0; i < n; i++) { o[i * 4] = r() * 2 * R; o[i * 4 + 1] = r() * 2 * R; o[i * 4 + 2] = r(); o[i * 4 + 3] = r(); }
    g.setAttribute('aO', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = n;
    const m = new THREE.MeshStandardMaterial({ map: cached('trava', leafTex.trava), alphaTest: coarse ? 0.12 : far ? 0.2 : 0.3, side: THREE.DoubleSide, roughness: 0.86 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.grassU, own, this.trace?.uni);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aO; uniform vec3 uCam; uniform vec3 uF[4]; ${this.trace ? '\n#define TRACE\nuniform sampler2D tT;' : ''}
uniform float uR,uIn,uHalf,uT,uN,uD; uniform sampler2D tH,tS; varying vec4 vC; varying float vGy; uniform vec3 uA,uB; uniform float uBloom,uWhite;\nfloat hAt(vec2 p){ return texture2D(tH, ((p+uHalf)/(2.*uHalf)*(uN-1.)+.5)/uN).r; }`)
        .replace('#include <beginnormal_vertex>', `
          vec2 gp = mod(aO.xy - uCam.xz + uR, 2.*uR) - uR + uCam.xz;
          float e=1.5; float gh=hAt(gp);
          vec3 objectNormal = normalize(vec3(hAt(gp-vec2(e,0.))-hAt(gp+vec2(e,0.)), 2.*e, hAt(gp-vec2(0.,e))-hAt(gp+vec2(0.,e))));`)
        .replace('#include <begin_vertex>', `
          float gd = length(gp-uCam.xz);
          float dens = texture2D(tS, (gp+uHalf)/(2.*uHalf)).a*uD * step(max(abs(gp.x),abs(gp.y)), uHalf-2.);
          float gs = step(aO.z*.85+.08, dens) * clamp(((1.-smoothstep(uR*.55, uR*.98, gd))*1.25-fract(aO.w*31.7))*5.,0.,1.) * (uIn > 0. ? clamp((smoothstep(uIn*.6, uIn*.95, gd)*1.25-fract(aO.w*17.3))*5.,0.,1.) : 1.) * (.62+fract(aO.w*7.3)*.72) * mix(1.+.3*uBloom, .72, uWhite); gs *= .72+.5*smoothstep(-.6,.8,sin(gp.x*.11+1.3)*sin(gp.y*.083)+.5*sin(gp.x*.31)*sin(gp.y*.27)); // ostrůvky vyšší a nižší trávy
          for (int i=0;i<4;i++) if (uF[i].z > 0.) gs *= smoothstep(uF[i].z*.75, uF[i].z, length(gp-uF[i].xy)); // udusaná místa
          vec2 lean = vec2(0.); float press = 0.;
          #ifdef TRACE
            vec2 tu = gp/(2.*uHalf)+.5; vec4 tq = texture2D(tT, tu); press = tq.a;
            if (press > .02) { float k = .28/(2.*uHalf); lean = vec2(texture2D(tT,tu-vec2(k,0.)).a-texture2D(tT,tu+vec2(k,0.)).a, texture2D(tT,tu-vec2(0.,k)).a-texture2D(tT,tu+vec2(0.,k)).a); lean += (vec2(aO.z,aO.w)-.5)*.5; gs *= 1.-smoothstep(.45,.75,tq.g); }
          #endif
          float an = aO.w*6.283; vec3 q = position*gs; q.y *= 1.-press*.88; q.xz = mat2(cos(an),-sin(an),sin(an),cos(an))*q.xz;
          float wv = sin(uT*1.9+gp.x*.35+gp.y*.2)*.5+sin(uT*3.7+gp.x*1.1)*.2; q.xz += position.y*position.y*gs*vec2(.55,.35)*wv*.55*(1.-press); q.xz += lean*position.y*gs*press*1.3;
          vec3 transformed = vec3(gp.x, gh-.04, gp.y) + q;
          vC.rgb = mix(uA,uB, clamp(aO.z*.5 + .42*sin(gp.x*.07)*sin(gp.y*.05)+.16*sin(gp.x*.41+gp.y*.33)+.22,0.,1.)); vGy = uv.y;
          float pick = fract(aO.z*13.7+aO.w*5.1), meadow = smoothstep(.15,.7, sin(gp.x*.045+2.)*sin(gp.y*.052)+.35*sin(gp.x*.19)*sin(gp.y*.23)); vC.a = pick < .5 ? 0. : pick < .74 ? 1. : pick < mix(.985, .89, meadow*uBloom) ? 2. : 3.*uBloom;
          vMapUv = vec2((uv.x*.98+.01+vC.a)*.25, uv.y);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vC; varying float vGy; uniform float uWhite; uniform vec3 uSunD;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n{ vec3 c0 = diffuseColor.rgb; float own = vC.a > 2.5 ? smoothstep(.10,.26, max(max(c0.r,c0.g),c0.b)-min(min(c0.r,c0.g),c0.b) + smoothstep(.72,.86,c0.b)) : 0.; diffuseColor.rgb = mix(mix(c0, vec3(dot(c0,vec3(.33))), .35)*vC.rgb*vec3(1.55,1.72,1.6), c0*.8, own); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.74,.78,.84), uWhite*smoothstep(.25,.95,vGy+(c0.g-.5)*.35)*.82); }')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
          { vec3 sd = directionalLights[0].direction; float tr = pow(max(dot(normalize(vViewPosition), -sd), 0.), 4.); reflectedLight.directDiffuse += reflectedLight.directDiffuse * (vec3(.9,.85,.3)*tr*1.1*vGy) ; reflectedLight.directSpecular *= .25; }
          #endif`)
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = 0.2; mesh.userData.own = own; this.group.add(mesh); return mesh;
    };
    this.grass = layer(quality.grass, quality.grassRange, false); if (quality.far) { this.grassFar = layer(...quality.far, true); this.grassIn = quality.grassRange; if (quality.haze?.[1] > quality.far[1]) this.grassHaze = layer(...quality.haze, true, true); }
  }
  /** Změna dohledu uprostřed bitvy: trávu vysadí znovu, stromům posune hranici podrobností */
  setReach(quality) {
    this.near = quality.treeNear; this.view = quality.view; if (!this.grass || !quality.grass) return; const vis = [this.grass.visible, this.grassFar?.visible ?? true];
    this.dispose(); for (const k of ['grass', 'grassFar', 'grassHaze']) { const m = this[k]; if (m) { this.group.remove(m); m.geometry.dispose(); m.material.dispose(); } this[k] = null; }
    this.#grass(this.data, quality); this.setGrassVisible(...vis);
  }
  dispose() { if (this.grass) { this.grassU.tH.value.dispose(); this.grassU.tS.value.dispose(); } }
  /** Místa bez trávy: [{ x, z, r }], nejvýš čtyři */
  flatten(list) { if (this.grass) this.grassU.uF.value.forEach((v, i) => (list[i] ? v.set(list[i].x, list[i].z, list[i].r) : v.set(0, 0, -1))); }
  /** V přiblíženém zaměřovači tráva před dělem nepřekáží, začíná až kus před tankem */
  setGrassVisible(near, far = near) { if (this.grassHaze) this.grassHaze.visible = far; if (this.grass) this.grass.visible = near; if (this.grassFar) { this.grassFar.visible = far; this.grassFar.userData.own.uIn.value = near ? this.grassIn : 34; } }
}
