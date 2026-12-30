import { defineConfig } from 'vite';
// Označení sestavení: hra ho má v sobě a vedle ní leží ve version.json, podle toho otevřená stránka pozná, že vyšla nová verze
const now = new Date().toISOString();
export default defineConfig(({ command }) => ({
  base: './',
  server: { open: false },
  define: { __BUILD__: JSON.stringify(now.slice(0, 10)), __BUILD_ID__: JSON.stringify(command === 'build' ? now : '') },
  plugins: [{ name: 'version', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id: now }) }); } }],
  optimizeDeps: { include: ['@colyseus/sdk', 'three'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200, assetsInlineLimit: 100000 },
  envDir: '..'
}));
