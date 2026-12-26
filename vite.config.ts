import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'docs',
    emptyOutDir: false,
    sourcemap: false,
    target: 'es2022',
    assetsDir: 'studio-assets',
    rollupOptions: {
      output: {
        manualChunks: undefined
      }
    }
  },
  server: {
    port: 4173,
    strictPort: false
  }
});
