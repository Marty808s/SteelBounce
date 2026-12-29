// Kamufláže. Koupí se jednou a jdou použít na všechny tanky. Mění jen vzhled.
export const CAMOS = [
  { id: 'winter', name: 'Zimní', credits: 6000, paint: { seed: 1201, style: 'blob', colors: ['#d4d8d8', '#aab2b4', '#7d8584'] } },
  { id: 'desert', name: 'Pouštní', credits: 6000, paint: { seed: 1213, style: 'blob', colors: ['#b39a6c', '#8d6f47', '#c9b68c'] } },
  { id: 'forest', name: 'Lesní', credits: 6000, paint: { seed: 1223, style: 'splinter', colors: ['#3f4c2a', '#5f6b38', '#4a3a26'] } },
  { id: 'city', name: 'Městská', credits: 9000, paint: { seed: 1231, style: 'splinter', colors: ['#6d7072', '#484b4e', '#94948c'] } },
  { id: 'night', name: 'Noční', credits: 12000, paint: { seed: 1249, style: 'stripe', colors: ['#2a2f35', '#3b434a', '#1b1f23'] } },
  { id: 'tiger', name: 'Tygří pruhy', credits: 18000, paint: { seed: 1259, style: 'stripe', colors: ['#a07a34', '#33291a', '#6a5426'] } },
  // odměna za kampaň, nedá se koupit
  { id: 'steel', name: 'Broušená ocel', credits: null, paint: { seed: 1277, style: 'splinter', colors: ['#7f868c', '#aab1b5', '#c46a1c'] } },
];
export const getCamo = (id) => CAMOS.find((c) => c.id === id) || null;
