import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  server: { open: false },
  optimizeDeps: { include: ['@colyseus/sdk', 'three'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200, assetsInlineLimit: 100000 },
  envDir: '..'
});

