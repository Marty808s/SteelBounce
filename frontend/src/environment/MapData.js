// Sestaví z definice mapy veškerá data: terén, povrchy, objekty, stromy, kolize, navigaci.
// Čistá data bez grafiky – používá je simulace, testy i pohled (MapView).
import { HeightField } from './HeightField.js';
import { OBJECTS, addColliders } from './objectDefs.js';
import { CollisionWorld } from '../physics/CollisionWorld.js';
import { NavGrid } from '../ai/NavGrid.js';
import { Noise2D, makeRng, smoothstep, clamp, lerp } from '../utils/math.js';

function catmull(points, stepLen) {
  const out = [], P = (i) => points[clamp(i, 0, points.length - 1)];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / stepLen));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3)));
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

export function buildMapData(def) {
  const noise = new Noise2D(def.seed), rng = makeRng(def.seed * 7 + 1);
  const field = new HeightField(def.size, def.cells);
  field.water = def.water ?? null;
  const raw = (x, z) => def.height(x, z, noise);
  const n = field.n, H = field.h;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] = raw(-field.half + i * field.step, -field.half + j * field.step);

  if (def.ice != null) { // led: dno zarovnáme na hladinu a zapamatujeme si hloubku
    field.ice = new Float32Array(H.length); field.iceLevel = def.ice;
    for (let k = 0; k < H.length; k++) if (H[k] < def.ice) { field.ice[k] = def.ice - H[k]; H[k] = def.ice; }
  }

  // --- silnice: vyhlazený výškový profil vtlačený do terénu ---
  const roads = (def.roads || []).map((r) => {
    const pts = catmull(r.points, 1.5);
    const hs = pts.map(([x, z]) => field.heightAt(x, z));
    const W = 14;
    const sm = hs.map((_, i) => { let s = 0, c = 0; for (let k = -W; k <= W; k++) { const q = hs[i + k]; if (q !== undefined) { s += q; c++; } } return s / c; });
    return { width: r.width, pts, hs: sm };
  });
  const stampRoads = (N, step, reach) => {
    const dist = new Float32Array(N * N).fill(1e3), hh = new Float32Array(N * N);
    for (const r of roads) r.pts.forEach(([x, z], k) => {
      const R = r.width / 2 + reach;
      const i0 = Math.max(0, Math.floor((x - R + field.half) / step)), i1 = Math.min(N - 1, Math.ceil((x + R + field.half) / step));
      const j0 = Math.max(0, Math.floor((z - R + field.half) / step)), j1 = Math.min(N - 1, Math.ceil((z + R + field.half) / step));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(-field.half + i * step - x, -field.half + j * step - z) - r.width / 2;
        if (d < dist[j * N + i]) { dist[j * N + i] = d; hh[j * N + i] = r.hs[k]; }
      }
    });
    return { dist, hh };
  };
  const rd = stampRoads(n, field.step, 10);
  for (let k = 0; k < H.length; k++) if (rd.dist[k] < 9) H[k] = lerp(rd.hh[k], H[k], smoothstep(1, 9, rd.dist[k]));

  // --- objekty: plošiny pod budovami ---
  const objects = def.objects(rng).map((o, index) => ({ rot: 0, ...o, index }));
  for (const o of objects) {
    const p = OBJECTS[o.type].pad;
    if (!p) continue;
    const h0 = o.h0 = o.level ?? field.heightAt(o.x, o.z), R = p + 10;
    for (let j = Math.max(0, Math.floor((o.z - R + field.half) / field.step)); j <= Math.min(n - 1, Math.ceil((o.z + R + field.half) / field.step)); j++)
      for (let i = Math.max(0, Math.floor((o.x - R + field.half) / field.step)); i <= Math.min(n - 1, Math.ceil((o.x + R + field.half) / field.step)); i++) {
        const d = Math.hypot(-field.half + i * field.step - o.x, -field.half + j * field.step - o.z);
        H[j * n + i] = lerp(h0, H[j * n + i], smoothstep(p, R, d));
      }
  }
  // malé dřevěné kůlny u stavení: mimo cesty, vodu, svahy a místa startu
  {
    const starts = [...def.spawns.player, ...def.spawns.enemy], home = objects.filter((o) => ['house', 'farmhouse', 'barn', 'adobe', 'adobeTall', 'depot', 'sawmill'].includes(o.type)), size = (o) => Math.hypot(OBJECTS[o.type].w, OBJECTS[o.type].d) / 2, base = def.base || {}; let left = 9;
    home.forEach((o, i) => {
      if (left <= 0) return; const far = size(o) + 5.5;
      for (let k = 0; k < 6; k++) {
        const a = o.rot + (i % 2 ? 1 : -1) * (0.75 + k * 1.05), x = o.x + Math.sin(a) * far, z = o.z + Math.cos(a) * far, gi = Math.round((x + field.half) / field.step), gj = Math.round((z + field.half) / field.step), h = field.heightAt(x, z);
        if (Math.max(Math.abs(x), Math.abs(z)) > field.half * 0.8 || rd.dist[gj * n + gi] < 4.5 || (field.water != null && h < field.water + 1) || field.iceAt?.(x, z)) continue;
        if ([[3, 3], [-3, 3], [3, -3], [-3, -3]].some(([p, q]) => Math.abs(field.heightAt(x + p, z + q) - h) > 0.45)) continue;
        if (starts.some((s) => Math.hypot(s[0] - x, s[1] - z) < 20) || Math.hypot((base.x ?? 1e9) - x, (base.z ?? 1e9) - z) < (base.r || 0) + 5) continue;
        if (objects.some((q) => Math.hypot(q.x - x, q.z - z) < size(q) + 4)) continue;
        objects.push({ type: 'shed', x, z, rot: o.rot + 1.57 * (k % 2) + 0.12, index: objects.length }); left--; break;
      }
    });
  }
  const collision = new CollisionWorld(field);
  for (const o of objects) { o.y = field.heightAt(o.x, o.z); addColliders(collision, o, o.y); }

  // --- povrchy (splat mapa): R hlína, G skála, B cesta, A hustota trávy ---
  const SN = 512, ss = def.size / (SN - 1), splat = new Uint8Array(SN * SN * 4), grip = new Float32Array(SN * SN);
  const rs = stampRoads(SN, ss, 5);
  const S = def.surface;
  for (let j = 0; j < SN; j++) for (let i = 0; i < SN; i++) {
    const x = -field.half + i * ss, z = -field.half + j * ss, k = j * SN + i;
    const ny = field.normalAt(x, z).y, h = field.heightAt(x, z);
    const n1 = noise.fbm(x * 0.03 + 40, z * 0.03, 4), n2 = noise.get(x * 0.22, z * 0.22);
    let rock = smoothstep(S.rock[0], S.rock[1], ny + n1 * 0.05);
    let dirt = smoothstep(S.dirt[0], S.dirt[1], n1 + n2 * 0.12);
    if (field.water != null) dirt = Math.max(dirt, 1 - smoothstep(0.3, 1.6, h - field.water + n2 * 0.4));
    const rdn = rs.dist[k] + n2 * 0.9;
    const road = 1 - smoothstep(-0.8, 0.5, rdn);
    dirt = Math.max(dirt, (1 - smoothstep(0.5, 3.5, rdn)) * 0.8);
    const forest = (def.forests || []).reduce((m, f) => Math.max(m, 1 - smoothstep(f.r * 0.7, f.r, Math.hypot(x - f.x, z - f.z))), 0);
    dirt = Math.max(dirt, forest * (0.45 + n1 * 0.8));
    dirt = clamp(dirt, 0, 1);
    splat[k * 4] = dirt * 255; splat[k * 4 + 1] = clamp(rock, 0, 1) * 255; splat[k * 4 + 2] = road * 255;
    splat[k * 4 + 3] = clamp((1 - dirt * 0.95) * (1 - rock) * (1 - road) * ((field.water != null && h < field.water + 0.25) || field.iceAt(x, z) ? 0 : 1), 0, 1) * 255;
    grip[k] = lerp(lerp(S.grip, S.grip * 0.9, dirt), 1.08, road);
  }
  for (const o of objects) { // pod budovami neroste tráva
    const def2 = OBJECTS[o.type], r = Math.hypot(def2.w, def2.d) / 2 + 0.6, c = Math.cos(o.rot), s = Math.sin(o.rot);
    for (let j = Math.floor((o.z - r + field.half) / ss); j <= (o.z + r + field.half) / ss; j++) for (let i = Math.floor((o.x - r + field.half) / ss); i <= (o.x + r + field.half) / ss; i++) {
      if (i < 0 || j < 0 || i >= SN || j >= SN) continue;
      const dx = -field.half + i * ss - o.x, dz = -field.half + j * ss - o.z;
      if (Math.abs(dx * c - dz * s) < def2.w / 2 + 0.9 && Math.abs(dx * s + dz * c) < def2.d / 2 + 0.9) {
        const k = (j * SN + i) * 4;
        splat[k + 3] = 0; if (def2.w > 3) splat[k] = Math.max(splat[k], 200);
      }
    }
  }
  field.grip = grip; field.gripN = SN;
  const splatAt = (x, z, c) => {
    const i = clamp(Math.round((x + field.half) / ss), 0, SN - 1), j = clamp(Math.round((z + field.half) / ss), 0, SN - 1);
    return splat[(j * SN + i) * 4 + c] / 255;
  };

  // --- stromy, keře, kameny ---
  const spawns = [...def.spawns.player, ...def.spawns.enemy];
  const trees = [], rocks = [], bushes = [];
  const occupied = new Map();
  const free = (x, z, r) => {
    const cx = Math.floor(x / 4), cz = Math.floor(z / 4);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of occupied.get((cx + a) * 1000 + cz + b) || []) if (Math.hypot(o[0] - x, o[1] - z) < r) return false;
    return true;
  };
  const put = (x, z) => { const k = Math.floor(x / 4) * 1000 + Math.floor(z / 4); if (!occupied.has(k)) occupied.set(k, []); occupied.get(k).push([x, z]); };
  const okSpot = (x, z, r, slope) => {
    if (Math.abs(x) > field.half - 4 || Math.abs(z) > field.half - 4) return false;
    if (field.normalAt(x, z).y < slope || splatAt(x, z, 2) > 0.05) return false;
    if (field.water != null && field.heightAt(x, z) < field.water + 0.5) return false;
    if (field.iceAt(x, z)) return false;
    for (const s of spawns) if (Math.hypot(s[0] - x, s[1] - z) < 11) return false;
    let hit = false;
    collision.query(x, z, r + 1.2, (c) => { if (!c.tree && CollisionWorld.pushOut(c, x, z, r + 1)) hit = true; });
    return !hit;
  };
  const addTree = (x, z, kind) => {
    const scale = rng.range(0.75, 1.25);
    const t = { x, z, y: field.heightAt(x, z) - 0.15, kind, scale, rot: rng() * 6.28, index: trees.length };
    trees.push(t); put(x, z);
    collision.add({ kind: 'circle', x, z, r: 0.42 * scale, y0: t.y - 1, y1: t.y + 9 * scale, breakable: 1.6, soft: true, tree: true, ref: t.index });
  };
  for (const f of def.forests || []) {
    const count = Math.round(f.r * f.r * 3.14 * f.density);
    for (let i = 0; i < count; i++) {
      const a = rng() * 6.283, r = Math.sqrt(rng()) * f.r, x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r;
      if (free(x, z, 3.2) && okSpot(x, z, 0.5, 0.8)) addTree(x, z, rng.pick(f.kinds));
      if (rng() < 0.3) { const bx = x + rng.range(-4, 4), bz = z + rng.range(-4, 4); if (okSpot(bx, bz, 0.3, 0.75)) bushes.push({ x: bx, z: bz, y: field.heightAt(bx, bz), s: rng.range(0.6, 1.4), rot: rng() * 6 }); }
    }
  }
  const sc = def.scatter;
  for (let i = 0; i < sc.trees; i++) {
    const x = rng.range(-field.half, field.half), z = rng.range(-field.half, field.half);
    if (free(x, z, 5) && okSpot(x, z, 1, 0.85)) addTree(x, z, rng.pick(sc.kinds));
  }
  for (let i = 0; i < sc.bushes; i++) {
    const x = rng.range(-field.half, field.half), z = rng.range(-field.half, field.half);
    if (okSpot(x, z, 0.3, 0.75)) bushes.push({ x, z, y: field.heightAt(x, z), s: rng.range(0.6, 1.5), rot: rng() * 6 });
  }
  for (let i = 0; i < sc.rocks; i++) {
    const x = rng.range(-field.half, field.half), z = rng.range(-field.half, field.half);
    const s = rng() < 0.3 ? rng.range(1.6, sc.rockMax) : rng.range(0.3, 0.9);
    if (!free(x, z, s + 2) || !okSpot(x, z, s, 0.7)) continue;
    const y = field.heightAt(x, z);
    rocks.push({ x, z, y, s, rot: rng() * 6, v: rng.int(0, 2), sy: rng.range(0.7, 1.15) });
    if (s > 1) { put(x, z); collision.add({ kind: 'circle', x, z, r: s * 0.92, y0: y - 1, y1: y + s * 0.85 }); }
  }
  // kulisa za hranicí mapy – bez kolizí
  const decor = [];
  for (let i = 0; i < sc.decor; i++) {
    const a = rng() * 6.283, r = rng.range(field.half * 1.02, field.half * 1.75), x = Math.cos(a) * r * 1.1, z = Math.sin(a) * r * 1.1;
    if (Math.max(Math.abs(x), Math.abs(z)) < field.half + 3) continue;
    const y = raw(x, z);
    if ((field.water != null && y < field.water + 0.6) || (def.ice != null && y < def.ice + 0.4)) continue;
    decor.push({ x, z, y: y - 0.3, kind: rng.pick(sc.kinds), scale: rng.range(0.8, 1.35), rot: rng() * 6.28, index: -1 });
  }

  // vysoké křoviny: skupiny keřů, za kterými se tank schová
  for (let i = 0; i < (sc.thickets ?? 46); i++) {
    const cx = rng.range(-field.half + 20, field.half - 20), cz = rng.range(-field.half + 20, field.half - 20), a = rng() * 6.283; if (!okSpot(cx, cz, 2, 0.85)) continue;
    for (let k = 0, n = rng.int(4, 6); k < n; k++) { const l = (k - (n - 1) / 2) * 1.9, w = rng.range(-0.8, 0.8), x = cx + Math.cos(a) * l - Math.sin(a) * w, z = cz + Math.sin(a) * l + Math.cos(a) * w; if (okSpot(x, z, 0.6, 0.75)) bushes.push({ x, z, y: field.heightAt(x, z), s: rng.range(1.9, 2.6), rot: rng() * 6 }); }
  }

  const nav = new NavGrid(field, collision);
  return { def, field, raw, collision, nav, objects, roads, splat, splatN: SN, trees, rocks, bushes, decor };
}

const ready = new Map();
/** Pro server: mapa se postaví jen jednou a každá bitva dostane vlastní překážky. Stavba trvá i přes vteřinu a ostatní bitvy by zatím stály. */
export function sharedMapData(def) {
  if (!ready.has(def.id)) ready.set(def.id, buildMapData(def));
  const m = ready.get(def.id);
  return { ...m, collision: m.collision.clone(), objects: m.objects.map((o) => ({ ...o })) };
}
