import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

const pages = ['index', 'machines', 'items', 'item', 'machine', 'reactor'];

export default defineConfig({
  base: './',                       // relative links, so the built site works from any folder
  appType: 'mpa',
  plugins: [tailwindcss()],
  build: {
    chunkSizeWarningLimit: 700,     // the game data (recipes, items) is one big chunk
    rollupOptions: { input: Object.fromEntries(pages.map((p) => [p, resolve(import.meta.dirname, `${p}.html`)])) },
  },
});
