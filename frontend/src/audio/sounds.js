// Nahrávky přibalené ke hře. Soubor v src/assets/audio lze nahradit vlastním stejného jména (mp3, ogg i wav).
const files = import.meta.glob('../assets/audio/*.{mp3,ogg,wav}', { query: '?inline', import: 'default', eager: true });
export default Object.fromEntries(Object.entries(files).map(([p, d]) => [p.split('/').pop().replace(/\.\w+$/, ''), d]));
