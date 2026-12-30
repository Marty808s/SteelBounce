import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  server: { open: false },
  define: { __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 10)) },
  optimizeDeps: { include: ['@colyseus/sdk', 'three'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200, assetsInlineLimit: 100000 },
  envDir: '..'
});

