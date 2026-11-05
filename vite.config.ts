import { defineConfig } from 'vite';
import { resolve } from 'node:path';
export default defineConfig({
  server: { port: 5180, host: true },
  build: { rollupOptions: { input: { main: resolve(__dirname, 'index.html'), catlab: resolve(__dirname, 'lab/cat.html'), minerlab: resolve(__dirname, 'lab/miner.html'), shoplab: resolve(__dirname, 'lab/shop.html'), minelab: resolve(__dirname, 'lab/mine.html') } } },
});
