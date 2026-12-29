// Vojenská topografická mapa vykreslená z dat terénu: stínování, vrstevnice, lesy, cesty, budovy.
// Sever (+Z) je nahoře; +X leží vlevo, aby mapa nebyla zrcadlená.
import { OBJECTS } from '../environment/objectDefs.js';

export function drawTopoMap(data, size = 512) {
  const { field, def } = data, c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size), px = field.size / size, desert = def.id === 'pevnost';
  const P = def.look.paper || (desert ? { base: [226, 203, 160], hi: [201, 152, 108], line: [140, 78, 46] } : { base: [214, 213, 180], hi: [190, 170, 124], line: [142, 106, 66] }), { base, hi, line } = P, H = (i, j) => field.heightAt(field.half - i * px, field.half - j * px);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const h = H(i, j), hx = H(i + 1, j), hy = H(i, j + 1), sh = Math.max(0.62, Math.min(1.15, 1 + (h - hx) * 0.09 / px - (hy - h) * 0.09 / px)), k = Math.min(1, Math.max(0, h / 34));
    let r = [0, 1, 2].map((q) => (base[q] + (hi[q] - base[q]) * k) * sh); const st = 2.5, a = Math.floor(h / st), b = Math.floor(hx / st), d = Math.floor(hy / st);
    if (field.water != null && h < field.water) r = [118, 158, 172]; else if (field.ice && field.iceAt(field.half - i * px, field.half - j * px)) r = [168, 200, 216]; else if (a !== b || a !== d) { const m = Math.max(a, b, d) % 4 === 0 ? 0.75 : 0.32; r = r.map((v, q) => v + (line[q] - v) * m); }
    img.data.set([...r, 255], (j * size + i) * 4);
  }
  g.putImageData(img, 0, 0); const X = (x) => (field.half - x) / px, k = size / 512;
  g.fillStyle = desert ? 'rgba(110,118,60,.75)' : 'rgba(74,104,58,.55)'; g.globalAlpha = data.trees.length > 2000 ? 0.6 : 1; for (const t of data.trees) { g.beginPath(); g.arc(X(t.x), X(t.z), 2.3 * k, 0, 7); g.fill(); }
  g.globalAlpha = 1; for (const [w, s] of [[2.4, '#5b4634'], [0.6, '#f7eed6']]) for (const r of data.roads) { g.strokeStyle = s; g.lineWidth = (r.width / px) * 0.72 + w * k; g.beginPath(); r.pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), X(z)) : g.moveTo(X(x), X(z)))); g.stroke(); }
  for (const o of data.objects) { const d = OBJECTS[o.type]; if ((d.breakable && o.type !== 'barricade') || o.type === 'hedgehog' || o.type === 'quay') continue; g.save(); g.translate(X(o.x), X(o.z)); g.rotate(-o.rot + Math.PI); g.fillStyle = ['bunker', 'tower', 'hangar', 'container', 'sandbags', 'barrier', 'factory', 'tram', 'barricade', 'stack', 'crane', 'ship', 'cistern', 'depot'].includes(o.type) ? '#3c4a3a' : '#7c2f22'; const w = Math.max(d.w / px, 2.2 * k), h = Math.max(d.d / px, 2.2 * k); g.fillRect(-w / 2, -h / 2, w, h); g.restore(); }
  return c;
}
