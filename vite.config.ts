import { defineConfig } from 'vite';
import { resolve } from 'node:path';
const r = (p: string) => resolve(__dirname, p);
export default defineConfig({
  server: { port: 5180, host: true },
  build: {
    rollupOptions: {
      input: {
        index: r('index.html'), game: r('game.html'), credits: r('credits.html'), guide: r('guide.html'), privacy: r('privacy.html'),
        about: r('about.html'), cats: r('cats.html'), tips: r('tips.html'), news: r('news.html'), contact: r('contact.html'), terms: r('terms.html'),
        map: r('lab/map.html'), catlab: r('lab/cat.html'), minerlab: r('lab/miner.html'), shoplab: r('lab/shop.html'), minelab: r('lab/mine.html'),
      },
    },
  },
});
