import { defineConfig } from 'vite';
import { resolve } from 'node:path';
const r = (p: string) => resolve(__dirname, p);
export default defineConfig({
  server: { port: 5180, host: true },
  build: {
    rollupOptions: {
      input: {
        index: r('index.html'), game: r('game.html'), credits: r('credits.html'),
        map: r('lab/map.html'), catlab: r('lab/cat.html'), minerlab: r('lab/miner.html'), shoplab: r('lab/shop.html'), minelab: r('lab/mine.html'),
        bloblab: r('lab/blob.html'), cat2lab: r('lab/cat2.html'), climblab: r('lab/climb.html'), catmovelab: r('lab/catmove.html'), houselab: r('lab/house.html'), marketlab: r('lab/market.html'),
      },
    },
  },
});
