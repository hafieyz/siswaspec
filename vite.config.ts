/// <reference types="vitest/config" />
// Builds only the React islands (docs/adr/0003). The old site is not processed
// by Vite: scripts/copy-static.mjs copies it into dist/ unchanged, and
// index.html loads islands/loader.js, which mounts islands lazily (ADR 0007).
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: { loader: fileURLToPath(new URL('./src/loader.ts', import.meta.url)) },
      output: {
        entryFileNames: 'islands/[name].js',
        chunkFileNames: 'islands/[name]-[hash].js',
        assetFileNames: 'islands/[name]-[hash][extname]',
      },
    },
  },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});
