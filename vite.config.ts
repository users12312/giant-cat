import { defineConfig } from 'vite';
import { resolve } from 'node:path';
const r = (p: string) => resolve(__dirname, p);
export default defineConfig({
  server: { port: 5180, host: true },
  build: {
    rollupOptions: {
      input: {
        index: r('index.html'), credits: r('credits.html'),
        houselab: r('lab/house.html'), marketlab: r('lab/market.html'), catmovelab: r('lab/catmove.html'),
      },
    },
  },
});
