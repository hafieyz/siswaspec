/// <reference types="vitest/config" />
// Builds only the React islands (docs/adr/0003). The old site is not processed
// by Vite: scripts/copy-static.mjs copies it into dist/ unchanged, and
// index.html loads islands/loader.js, which mounts islands lazily (ADR 0007).
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// Sonner injects its stylesheet as an inline <style> element when it loads,
// which the CSP blocks (style-src 'self', no 'unsafe-inline'). Remove that
// one call; the toaster island imports sonner/dist/styles.css as a file
// instead. Fails the build if a Sonner update changes the call, so the
// injection can never come back unnoticed.
const sonnerNoInlineStyle = {
  name: 'sonner-no-inline-style',
  transform(code: string, id: string) {
    if (!/[\\/]node_modules[\\/]sonner[\\/]dist[\\/]index\.mjs$/.test(id)) return null;
    const out = code.replace(/__insertCSS\("(?:[^"\\]|\\.)*"\)/, '');
    if (out === code) throw new Error('sonner-no-inline-style: the __insertCSS call was not found; check the Sonner update');
    return { code: out, map: null };
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), sonnerNoInlineStyle],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: {
        loader: fileURLToPath(new URL('./src/loader.ts', import.meta.url)),
        // Jadi Rakan's mascot, without React.
        'page-mascot': fileURLToPath(new URL('./src/page-mascot.ts', import.meta.url)),
      },
      output: {
        entryFileNames: 'islands/[name].js',
        chunkFileNames: 'islands/c/[name]-[hash].js',
        assetFileNames: 'islands/c/[name]-[hash][extname]',
      },
    },
  },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});
