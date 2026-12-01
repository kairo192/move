import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

/**
 * CEP panels are loaded from file:// where ES-module scripts are blocked by
 * CORS, so we emit one classic IIFE script and strip type="module"/crossorigin.
 */
function cepHtml(): Plugin {
  return {
    name: 'aura-cep-html',
    apply: 'build',
    enforce: 'post',
    transformIndexHtml(html) {
      return html
        .replace(/<script type="module" crossorigin/g, '<script defer')
        .replace(/<link rel="stylesheet" crossorigin/g, '<link rel="stylesheet"')
        .replace(/<link rel="modulepreload"[^>]*>/g, '');
    },
  };
}

export default defineConfig({
  root: resolve(__dirname, 'src/panel'),
  base: './',
  plugins: [react(), cepHtml()],
  server: { port: 5173, open: false },
  build: {
    outDir: resolve(__dirname, 'dist'),
    emptyOutDir: false,
    target: 'chrome88', // After Effects 2022 (CEP 11) ships Chromium 88
    modulePreload: false,
    cssCodeSplit: false,
    assetsInlineLimit: 100_000,
    rollupOptions: {
      output: {
        format: 'iife',
        entryFileNames: 'assets/panel.js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
});
