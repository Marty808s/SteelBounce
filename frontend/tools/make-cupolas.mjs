// Vyrobí src/tank/configs/cupolas.js: zásahovou plochu velitelských věžiček změřenou z modelů.
// Spustit po změně modelu: node tools/make-cupolas.mjs (ze složky frontend)
import { writeFileSync } from 'node:fs';
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { set: () => true, get: (t, k) => (k === 'createImageData' || k === 'getImageData' ? (w, h) => ({ data: new Uint8ClampedArray((w | 0) * (h | 0) * 4 || 4) }) : () => ({ addColorStop() {} })) }) }) };
const file = new URL('../src/tank/configs/cupolas.js', import.meta.url), r = (v) => Math.round(v * 1000) / 1000, out = {};
const { getBlueprint } = await import('../src/tank/TankView.js'), { TANKS } = await import('../src/tank/TankRegistry.js');
for (const t of TANKS) {
  const c = getBlueprint(t).cups[0]; if (!c) continue; const { min, max } = c.box, up = c.node === 'turret' ? t.turret.pivot[1] : 0;
  out[t.id] = [c.node, r((min.x + max.x) / 2), r((min.y + max.y) / 2 + up), r((min.z + max.z) / 2), r(max.x - min.x), r(max.y - min.y + 0.08), r(max.z - min.z)];
}
writeFileSync(file, `// Vyrábí tools/make-cupolas.mjs: [uzel, x, y, z, šířka, výška, délka] velitelské věžičky v metrech\nexport const CUPOLAS = {\n${Object.entries(out).map(([k, v]) => `  ${k}: ${JSON.stringify(v).replaceAll('"', "'").replaceAll(',', ', ')},`).join('\n')}\n};\n`);
console.log(Object.keys(out).length, 'z', TANKS.length);
