// Sníh na vodorovných plochách: střechy, kameny, koruny stromů. Zapíná ho mapa (look.snow).
export const SNOW = { value: 0 };
export function patchSnow(s, leaf) {
  s.uniforms.uSnow = SNOW;
  // v korunách sníh přibývá odspodu nahoru a drží hlavně na světlých koncích větví
  const k = leaf ? 'smoothstep(-.7, .75, n) * mix(.35, 1., smoothstep(.01, .07, diffuseColor.g)) * .86' : 'smoothstep(.3, .68, n)';
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow;')
    .replace('#include <lights_physical_fragment>', `if (uSnow > 0.) { float n = dot(normal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz), sn = ${k} * uSnow; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .84, .90), sn); roughnessFactor = mix(roughnessFactor, .88, sn); }
      #include <lights_physical_fragment>`);
}
export const snowy = (m) => { m.onBeforeCompile = (s) => patchSnow(s); return m; };
